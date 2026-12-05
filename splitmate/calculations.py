from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
import re

from .money import (
    CURRENCIES,
    decimal_to_plain_str,
    format_money,
    get_currency_info,
)


@dataclass
class Participant:
    id: str
    name: str
    color_index: int


@dataclass
class Expense:
    id: str
    description: str
    amount: Decimal
    date: str  # YYYY-MM-DD
    paid_by_id: str
    split_mode: str  # 'equal' | 'custom'
    shares: dict[str, Decimal]
    created_at: str
    updated_at: str


@dataclass
class SettlementRecord:
    id: str
    from_id: str
    to_id: str
    amount: Decimal
    date: str  # YYYY-MM-DD
    created_at: str


@dataclass
class Group:
    id: str
    name: str
    emoji: str
    currency: str
    participants: list[Participant]
    expenses: list[Expense]
    settlements: list[SettlementRecord]
    created_at: str
    updated_at: str


@dataclass
class ParticipantBalance:
    participant_id: str
    name: str
    color_index: int
    total_paid: Decimal
    total_share: Decimal
    payments_sent: Decimal
    payments_received: Decimal
    net: Decimal


@dataclass
class SuggestedPayment:
    from_id: str
    from_name: str
    to_id: str
    to_name: str
    amount: Decimal


@dataclass
class GroupSummary:
    total_expenses: Decimal
    total_settlements: Decimal
    balances: list[ParticipantBalance]
    suggested_payments: list[SuggestedPayment]
    is_settled: bool


def format_date_readable(date_str: str) -> str:
    try:
        parsed = date.fromisoformat(date_str)
        return parsed.strftime("%b %d, %Y").replace(" 0", " ")
    except ValueError:
        return date_str


def sort_expenses_newest_first(expenses: list[Expense]) -> list[Expense]:
    return sorted(
        expenses,
        key=lambda e: (e.date, e.created_at),
        reverse=True,
    )


def calculate_group_summary(group: Group) -> GroupSummary:
    info = get_currency_info(group.currency)
    zero = Decimal("0").quantize(info.step)

    balance_map: dict[str, ParticipantBalance] = {
        p.id: ParticipantBalance(
            participant_id=p.id,
            name=p.name,
            color_index=p.color_index,
            total_paid=zero,
            total_share=zero,
            payments_sent=zero,
            payments_received=zero,
            net=zero,
        )
        for p in group.participants
    }

    total_expenses = zero
    for expense in group.expenses:
        amt = expense.amount.quantize(info.step)
        total_expenses += amt
        if expense.paid_by_id in balance_map:
            balance_map[expense.paid_by_id].total_paid += amt
        for pid, share in expense.shares.items():
            if pid in balance_map:
                balance_map[pid].total_share += share.quantize(info.step)

    total_settlements = zero
    for settlement in group.settlements:
        amt = settlement.amount.quantize(info.step)
        total_settlements += amt
        if settlement.from_id in balance_map:
            balance_map[settlement.from_id].payments_sent += amt
        if settlement.to_id in balance_map:
            balance_map[settlement.to_id].payments_received += amt

    balances = list(balance_map.values())
    for entry in balances:
        entry.net = (
            entry.total_paid
            - entry.total_share
            + entry.payments_sent
            - entry.payments_received
        ).quantize(info.step)

    suggested_payments = compute_settlements(balances, group.currency)
    is_settled = all(entry.net == zero for entry in balances)

    return GroupSummary(
        total_expenses=total_expenses.quantize(info.step),
        total_settlements=total_settlements.quantize(info.step),
        balances=balances,
        suggested_payments=suggested_payments,
        is_settled=is_settled,
    )


def compute_settlements(
    balances: list[ParticipantBalance],
    currency_code: str,
) -> list[SuggestedPayment]:
    info = get_currency_info(currency_code)
    zero = Decimal("0").quantize(info.step)

    creditors = [
        {"id": b.participant_id, "name": b.name, "remaining": b.net}
        for b in balances
        if b.net > zero
    ]
    debtors = [
        {"id": b.participant_id, "name": b.name, "remaining": abs(b.net)}
        for b in balances
        if b.net < zero
    ]

    creditors.sort(key=lambda item: (-item["remaining"], item["name"].lower()))
    debtors.sort(key=lambda item: (-item["remaining"], item["name"].lower()))

    payments: list[SuggestedPayment] = []
    d_idx = 0
    c_idx = 0

    while d_idx < len(debtors) and c_idx < len(creditors):
        debtor = debtors[d_idx]
        creditor = creditors[c_idx]
        amount = min(debtor["remaining"], creditor["remaining"]).quantize(info.step)

        if amount > zero:
            payments.append(
                SuggestedPayment(
                    from_id=debtor["id"],
                    from_name=debtor["name"],
                    to_id=creditor["id"],
                    to_name=creditor["name"],
                    amount=amount,
                )
            )

        debtor["remaining"] = (debtor["remaining"] - amount).quantize(info.step)
        creditor["remaining"] = (creditor["remaining"] - amount).quantize(info.step)

        if debtor["remaining"] == zero:
            d_idx += 1
        if creditor["remaining"] == zero:
            c_idx += 1

    return payments


def get_participant_usage(group: Group, participant_id: str) -> dict[str, int | bool]:
    expense_count = 0
    for expense in group.expenses:
        in_shares = participant_id in expense.shares and (
            expense.shares[participant_id] > Decimal("0")
            or expense.split_mode == "equal"
        )
        if expense.paid_by_id == participant_id or in_shares:
            expense_count += 1

    settlement_count = sum(
        1
        for s in group.settlements
        if s.from_id == participant_id or s.to_id == participant_id
    )

    return {
        "in_use": (expense_count > 0 or settlement_count > 0),
        "expense_count": expense_count,
        "settlement_count": settlement_count,
    }


def describe_expense_split(expense: Expense, group: Group) -> str:
    participant_map = {p.id: p.name for p in group.participants}
    entries = [
        (participant_map.get(pid, "Someone"), amt)
        for pid, amt in expense.shares.items()
        if amt > Decimal("0") or expense.split_mode == "equal"
    ]
    if not entries:
        return "No participants assigned"

    if expense.split_mode == "equal":
        amounts = [amt for _, amt in entries]
        all_same = max(amounts) == min(amounts)
        if all_same:
            each_str = format_money(amounts[0], group.currency)
            if len(entries) == len(group.participants) and len(entries) > 1:
                return f"Split equally among all {len(entries)} people ({each_str} each)"
            names = ", ".join(name for name, _ in entries)
            return f"Split equally among {names} ({each_str} each)"
        parts = ", ".join(
            f"{name} {format_money(amt, group.currency)}" for name, amt in entries
        )
        return f"Split equally among {parts}"

    parts = ", ".join(
        f"{name} {format_money(amt, group.currency)}" for name, amt in entries
    )
    return f"Custom split: {parts}"


def build_readable_summary(
    group: Group,
    summary: GroupSummary,
    generated_at: datetime | None = None,
) -> str:
    now = generated_at or datetime.now()
    info = get_currency_info(group.currency)
    zero = Decimal("0").quantize(info.step)
    participant_names = {p.id: p.name for p in group.participants}

    lines: list[str] = []
    title = f"{group.emoji} {group.name} — SplitMate Summary"
    lines.append(title)
    lines.append("=" * max(28, len(title)))
    lines.append(f"Currency: {info.name} ({info.code} {info.symbol})")
    lines.append(f"Generated: {now.strftime('%b %d, %Y').replace(' 0', ' ')}")
    people_str = (
        ", ".join(p.name for p in group.participants)
        if group.participants
        else "None yet"
    )
    lines.append(f"People ({len(group.participants)}): {people_str}")
    exp_word = "expense" if len(group.expenses) == 1 else "expenses"
    lines.append(
        f"Total shared spending: {format_money(summary.total_expenses, group.currency)} across {len(group.expenses)} {exp_word}"
    )

    if summary.total_settlements > zero:
        pay_word = "payment" if len(group.settlements) == 1 else "payments"
        lines.append(
            f"Recorded settle-up payments: {format_money(summary.total_settlements, group.currency)} ({len(group.settlements)} {pay_word})"
        )

    lines.append("")
    lines.append("WHO OWES WHOM (SUGGESTED PAYMENTS)")
    lines.append("----------------------------------")
    if not group.participants:
        lines.append("Add participants to start tracking balances.")
    elif summary.is_settled:
        lines.append("Everyone is all settled up! No payments needed.")
    else:
        for idx, payment in enumerate(summary.suggested_payments, start=1):
            lines.append(
                f"{idx}. {payment.from_name} pays {payment.to_name} {format_money(payment.amount, group.currency)}"
            )

    lines.append("")
    lines.append("INDIVIDUAL BALANCES")
    lines.append("-------------------")
    if not summary.balances:
        lines.append("No participants in this group yet.")
    else:
        for b in summary.balances:
            if b.net > zero:
                status = f"Gets back {format_money(b.net, group.currency)}"
            elif b.net < zero:
                status = f"Owes {format_money(abs(b.net), group.currency)}"
            else:
                status = f"All square ({format_money(zero, group.currency)})"

            details = [
                f"Paid {format_money(b.total_paid, group.currency)}",
                f"Share {format_money(b.total_share, group.currency)}",
            ]
            if b.payments_sent > zero:
                details.append(f"Paid back {format_money(b.payments_sent, group.currency)}")
            if b.payments_received > zero:
                details.append(f"Received {format_money(b.payments_received, group.currency)}")

            lines.append(f"- {b.name}: {status} ({' | '.join(details)})")

    if group.settlements:
        lines.append("")
        lines.append("RECORDED SETTLEMENT PAYMENTS")
        lines.append("----------------------------")
        for s in group.settlements:
            from_name = participant_names.get(s.from_id, "Someone")
            to_name = participant_names.get(s.to_id, "Someone")
            lines.append(
                f"- {format_date_readable(s.date)}: {from_name} paid {to_name} {format_money(s.amount, group.currency)}"
            )

    lines.append("")
    lines.append("EXPENSE HISTORY")
    lines.append("---------------")
    sorted_expenses = sort_expenses_newest_first(group.expenses)
    if not sorted_expenses:
        lines.append("No expenses recorded yet.")
    else:
        for expense in sorted_expenses:
            payer_name = participant_names.get(expense.paid_by_id, "Someone")
            lines.append(
                f"- {format_date_readable(expense.date)} | {expense.description} | {format_money(expense.amount, group.currency)}"
            )
            lines.append(
                f"  Paid by {payer_name} · {describe_expense_split(expense, group)}"
            )

    lines.append("")
    return "\n".join(lines)


def build_summary_filename(group_name: str, generated_at: datetime | None = None) -> str:
    now = generated_at or datetime.now()
    slug = re.sub(r"[^a-z0-9]+", "-", group_name.lower().strip()).strip("-") or "group"
    return f"splitmate-{slug}-summary-{now.strftime('%Y-%m-%d')}.txt"


def serialize_group(group: Group) -> dict:
    summary = calculate_group_summary(group)
    info = CURRENCIES[group.currency]
    participant_map = {p.id: p for p in group.participants}
    sorted_expenses = sort_expenses_newest_first(group.expenses)

    return {
        "id": group.id,
        "name": group.name,
        "emoji": group.emoji,
        "currency": group.currency,
        "currency_info": {
            "code": info.code,
            "symbol": info.symbol,
            "name": info.name,
            "decimals": info.decimals,
            "example": info.example,
        },
        "participants": [
            {
                "id": p.id,
                "name": p.name,
                "color_index": p.color_index,
            }
            for p in group.participants
        ],
        "expenses": [
            {
                "id": e.id,
                "description": e.description,
                "amount": decimal_to_plain_str(e.amount, group.currency),
                "amount_formatted": format_money(e.amount, group.currency),
                "date": e.date,
                "date_formatted": format_date_readable(e.date),
                "paid_by_id": e.paid_by_id,
                "paid_by_name": participant_map[e.paid_by_id].name
                if e.paid_by_id in participant_map
                else "Someone",
                "split_mode": e.split_mode,
                "shares": {
                    pid: decimal_to_plain_str(amt, group.currency)
                    for pid, amt in e.shares.items()
                },
                "split_description": describe_expense_split(e, group),
            }
            for e in sorted_expenses
        ],
        "settlements": [
            {
                "id": s.id,
                "from_id": s.from_id,
                "from_name": participant_map[s.from_id].name
                if s.from_id in participant_map
                else "Someone",
                "to_id": s.to_id,
                "to_name": participant_map[s.to_id].name
                if s.to_id in participant_map
                else "Someone",
                "amount": decimal_to_plain_str(s.amount, group.currency),
                "amount_formatted": format_money(s.amount, group.currency),
                "date": s.date,
                "date_formatted": format_date_readable(s.date),
            }
            for s in group.settlements
        ],
        "summary": {
            "total_expenses": decimal_to_plain_str(summary.total_expenses, group.currency),
            "total_expenses_formatted": format_money(
                summary.total_expenses, group.currency
            ),
            "total_settlements": decimal_to_plain_str(
                summary.total_settlements, group.currency
            ),
            "total_settlements_formatted": format_money(
                summary.total_settlements, group.currency
            ),
            "is_settled": summary.is_settled,
            "balances": [
                {
                    "participant_id": b.participant_id,
                    "name": b.name,
                    "color_index": b.color_index,
                    "total_paid": decimal_to_plain_str(b.total_paid, group.currency),
                    "total_paid_formatted": format_money(b.total_paid, group.currency),
                    "total_share": decimal_to_plain_str(b.total_share, group.currency),
                    "total_share_formatted": format_money(b.total_share, group.currency),
                    "payments_sent": decimal_to_plain_str(
                        b.payments_sent, group.currency
                    ),
                    "payments_sent_formatted": format_money(
                        b.payments_sent, group.currency
                    ),
                    "payments_received": decimal_to_plain_str(
                        b.payments_received, group.currency
                    ),
                    "payments_received_formatted": format_money(
                        b.payments_received, group.currency
                    ),
                    "net": decimal_to_plain_str(b.net, group.currency),
                    "net_abs_formatted": format_money(abs(b.net), group.currency),
                    "status": (
                        "gets_back"
                        if b.net > Decimal("0")
                        else "owes"
                        if b.net < Decimal("0")
                        else "settled"
                    ),
                }
                for b in summary.balances
            ],
            "suggested_payments": [
                {
                    "from_id": sp.from_id,
                    "from_name": sp.from_name,
                    "to_id": sp.to_id,
                    "to_name": sp.to_name,
                    "amount": decimal_to_plain_str(sp.amount, group.currency),
                    "amount_formatted": format_money(sp.amount, group.currency),
                }
                for sp in summary.suggested_payments
            ],
            "readable_text": build_readable_summary(group, summary),
        },
    }
