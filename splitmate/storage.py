from __future__ import annotations

import contextlib
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import os
import sqlite3
import threading
import uuid

from .calculations import (
    Expense,
    Group,
    Participant,
    SettlementRecord,
    get_participant_usage,
)
from .money import (
    MoneyValidationError,
    decimal_to_plain_str,
    get_currency_info,
    parse_decimal_amount,
    split_equally,
    validate_custom_shares,
)


class AppError(Exception):
    """Base application error with HTTP status code."""

    status_code = 400


class NotFoundError(AppError):
    status_code = 404


class ConflictError(AppError):
    status_code = 409


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _today_iso() -> str:
    return date.today().isoformat()


def _validate_iso_date(date_str: str) -> str:
    text = (date_str or "").strip()
    try:
        parsed = date.fromisoformat(text)
    except ValueError as exc:
        raise AppError("Please pick a valid date.") from exc
    return parsed.isoformat()


class SplitMateStore:
    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._lock = threading.RLock()
        if db_path != ":memory:":
            parent = os.path.dirname(os.path.abspath(db_path))
            if parent:
                os.makedirs(parent, exist_ok=True)
        self._init_schema()

    @contextlib.contextmanager
    def _session(self):
        with self._lock:
            conn = sqlite3.connect(self.db_path, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            try:
                with conn:
                    yield conn
            finally:
                conn.close()

    def _init_schema(self) -> None:
        with self._session() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS groups (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    emoji TEXT NOT NULL,
                    currency TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS participants (
                    id TEXT PRIMARY KEY,
                    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    color_index INTEGER NOT NULL,
                    sort_order INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS expenses (
                    id TEXT PRIMARY KEY,
                    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
                    description TEXT NOT NULL,
                    amount TEXT NOT NULL,
                    date TEXT NOT NULL,
                    paid_by_id TEXT NOT NULL REFERENCES participants(id),
                    split_mode TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS expense_shares (
                    expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
                    participant_id TEXT NOT NULL REFERENCES participants(id),
                    amount TEXT NOT NULL,
                    PRIMARY KEY (expense_id, participant_id)
                );

                CREATE TABLE IF NOT EXISTS settlements (
                    id TEXT PRIMARY KEY,
                    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
                    from_id TEXT NOT NULL REFERENCES participants(id),
                    to_id TEXT NOT NULL REFERENCES participants(id),
                    amount TEXT NOT NULL,
                    date TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )

    def _load_group_with_conn(
        self, conn: sqlite3.Connection, group_id: str
    ) -> Group:
        row = conn.execute(
            "SELECT * FROM groups WHERE id = ?", (group_id,)
        ).fetchone()
        if row is None:
            raise NotFoundError("Group not found.")

        p_rows = conn.execute(
            "SELECT * FROM participants WHERE group_id = ? ORDER BY sort_order ASC",
            (group_id,),
        ).fetchall()
        participants = [
            Participant(
                id=r["id"],
                name=r["name"],
                color_index=int(r["color_index"]),
            )
            for r in p_rows
        ]

        e_rows = conn.execute(
            "SELECT * FROM expenses WHERE group_id = ? ORDER BY date DESC, created_at DESC",
            (group_id,),
        ).fetchall()

        share_rows = conn.execute(
            """
            SELECT es.expense_id, es.participant_id, es.amount
            FROM expense_shares es
            JOIN expenses e ON e.id = es.expense_id
            WHERE e.group_id = ?
            """,
            (group_id,),
        ).fetchall()

        shares_by_expense: dict[str, dict[str, Decimal]] = {}
        for sr in share_rows:
            shares_by_expense.setdefault(sr["expense_id"], {})[
                sr["participant_id"]
            ] = Decimal(sr["amount"])

        expenses = [
            Expense(
                id=r["id"],
                description=r["description"],
                amount=Decimal(r["amount"]),
                date=r["date"],
                paid_by_id=r["paid_by_id"],
                split_mode=r["split_mode"],
                shares=shares_by_expense.get(r["id"], {}),
                created_at=r["created_at"],
                updated_at=r["updated_at"],
            )
            for r in e_rows
        ]

        s_rows = conn.execute(
            "SELECT * FROM settlements WHERE group_id = ? ORDER BY date DESC, created_at DESC",
            (group_id,),
        ).fetchall()
        settlements = [
            SettlementRecord(
                id=r["id"],
                from_id=r["from_id"],
                to_id=r["to_id"],
                amount=Decimal(r["amount"]),
                date=r["date"],
                created_at=r["created_at"],
            )
            for r in s_rows
        ]

        return Group(
            id=row["id"],
            name=row["name"],
            emoji=row["emoji"],
            currency=row["currency"],
            participants=participants,
            expenses=expenses,
            settlements=settlements,
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    def list_groups(self) -> list[Group]:
        with self._session() as conn:
            rows = conn.execute(
                "SELECT id FROM groups ORDER BY created_at ASC"
            ).fetchall()
            return [self._load_group_with_conn(conn, r["id"]) for r in rows]

    def get_group(self, group_id: str) -> Group:
        with self._session() as conn:
            return self._load_group_with_conn(conn, group_id)

    def create_group(
        self,
        name: str,
        emoji: str = "🏠",
        currency: str = "USD",
        participant_names: list[str] | None = None,
    ) -> Group:
        clean_name = (name or "").strip()
        if not clean_name:
            raise AppError("Please give your group a name.")

        info = get_currency_info(currency)
        clean_emoji = (emoji or "🏠").strip() or "🏠"

        deduped_names: list[str] = []
        seen_lower: set[str] = set()
        for raw_person in participant_names or []:
            trimmed = (raw_person or "").strip()
            if not trimmed:
                continue
            low = trimmed.lower()
            if low in seen_lower:
                raise AppError(f'"{trimmed}" is already in the list.')
            seen_lower.add(low)
            deduped_names.append(trimmed)

        now = _utc_now_iso()
        group_id = _new_id("grp")

        with self._session() as conn:
            conn.execute(
                """
                INSERT INTO groups (id, name, emoji, currency, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (group_id, clean_name, clean_emoji, info.code, now, now),
            )
            for idx, person_name in enumerate(deduped_names):
                conn.execute(
                    """
                    INSERT INTO participants (id, group_id, name, color_index, sort_order)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (_new_id("p"), group_id, person_name, idx, idx),
                )
            return self._load_group_with_conn(conn, group_id)

    def create_sample_group(self) -> Group:
        group = self.create_group(
            name="Lakehouse Weekend",
            emoji="🏕️",
            currency="USD",
            participant_names=["Maya", "Ashish", "Ganesh", "Priya"],
        )
        p_by_name = {p.name: p.id for p in group.participants}
        today = date.today()

        self.add_expense(
            group.id,
            description="Cabin rental (2 nights)",
            amount_raw="480.00",
            date_str=(today - timedelta(days=3)).isoformat(),
            paid_by_id=p_by_name["Maya"],
            split_mode="equal",
            participant_ids=[
                p_by_name["Maya"],
                p_by_name["Ashish"],
                p_by_name["Ganesh"],
                p_by_name["Priya"],
            ],
        )
        self.add_expense(
            group.id,
            description="Groceries & snacks",
            amount_raw="100.00",
            date_str=(today - timedelta(days=2)).isoformat(),
            paid_by_id=p_by_name["Ashish"],
            split_mode="equal",
            participant_ids=[
                p_by_name["Maya"],
                p_by_name["Ashish"],
                p_by_name["Ganesh"],
            ],
        )
        self.add_expense(
            group.id,
            description="Pizza night & drinks",
            amount_raw="74.50",
            date_str=(today - timedelta(days=1)).isoformat(),
            paid_by_id=p_by_name["Priya"],
            split_mode="custom",
            participant_ids=[
                p_by_name["Maya"],
                p_by_name["Ashish"],
                p_by_name["Ganesh"],
                p_by_name["Priya"],
            ],
            custom_shares_raw={
                p_by_name["Maya"]: "18.50",
                p_by_name["Ashish"]: "21.00",
                p_by_name["Ganesh"]: "16.50",
                p_by_name["Priya"]: "18.50",
            },
        )
        return self.get_group(group.id)

    def update_group(
        self,
        group_id: str,
        name: str,
        emoji: str,
        currency: str,
    ) -> Group:
        clean_name = (name or "").strip()
        if not clean_name:
            raise AppError("Please enter a group name.")
        info = get_currency_info(currency)
        clean_emoji = (emoji or "🏠").strip() or "🏠"

        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            if (group.expenses or group.settlements) and info.code != group.currency:
                raise ConflictError(
                    "Currency can't be changed while expenses are recorded so existing amounts stay accurate."
                )
            conn.execute(
                """
                UPDATE groups SET name = ?, emoji = ?, currency = ?, updated_at = ?
                WHERE id = ?
                """,
                (clean_name, clean_emoji, info.code, _utc_now_iso(), group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def delete_group(self, group_id: str) -> None:
        with self._session() as conn:
            cur = conn.execute("DELETE FROM groups WHERE id = ?", (group_id,))
            if cur.rowcount == 0:
                raise NotFoundError("Group not found.")

    def add_participant(self, group_id: str, name: str) -> tuple[Group, Participant]:
        clean_name = (name or "").strip()
        if not clean_name:
            raise AppError("Enter a name to add someone to the group.")

        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            if any(p.name.lower() == clean_name.lower() for p in group.participants):
                raise ConflictError(
                    f'Someone named "{clean_name}" is already in this group.'
                )

            max_color = max((p.color_index for p in group.participants), default=-1)
            max_order_row = conn.execute(
                "SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM participants WHERE group_id = ?",
                (group_id,),
            ).fetchone()
            next_order = int(max_order_row["max_order"]) + 1
            pid = _new_id("p")
            new_participant = Participant(
                id=pid,
                name=clean_name,
                color_index=max_color + 1,
            )

            conn.execute(
                """
                INSERT INTO participants (id, group_id, name, color_index, sort_order)
                VALUES (?, ?, ?, ?, ?)
                """,
                (pid, group_id, clean_name, new_participant.color_index, next_order),
            )
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (_utc_now_iso(), group_id),
            )
            return self._load_group_with_conn(conn, group_id), new_participant

    def rename_participant(
        self, group_id: str, participant_id: str, new_name: str
    ) -> Group:
        clean_name = (new_name or "").strip()
        if not clean_name:
            raise AppError("Names cannot be empty.")

        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            target = next(
                (p for p in group.participants if p.id == participant_id), None
            )
            if target is None:
                raise NotFoundError("Participant not found.")

            if any(
                p.id != participant_id and p.name.lower() == clean_name.lower()
                for p in group.participants
            ):
                raise ConflictError(
                    f'Someone named "{clean_name}" is already in this group.'
                )

            conn.execute(
                "UPDATE participants SET name = ? WHERE id = ? AND group_id = ?",
                (clean_name, participant_id, group_id),
            )
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (_utc_now_iso(), group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def remove_participant(self, group_id: str, participant_id: str) -> Group:
        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            target = next(
                (p for p in group.participants if p.id == participant_id), None
            )
            if target is None:
                raise NotFoundError("Participant not found.")

            usage = get_participant_usage(group, participant_id)
            if usage["in_use"]:
                parts: list[str] = []
                exp_count = int(usage["expense_count"])
                set_count = int(usage["settlement_count"])
                if exp_count > 0:
                    parts.append(
                        f"{exp_count} {'expense' if exp_count == 1 else 'expenses'}"
                    )
                if set_count > 0:
                    parts.append(
                        f"{set_count} {'recorded payment' if set_count == 1 else 'recorded payments'}"
                    )
                raise ConflictError(
                    f"{target.name} is part of {' and '.join(parts)}. Edit or remove those first so everyone's totals stay accurate."
                )

            conn.execute(
                "DELETE FROM participants WHERE id = ? AND group_id = ?",
                (participant_id, group_id),
            )
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (_utc_now_iso(), group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def _resolve_shares(
        self,
        group: Group,
        amount: Decimal,
        paid_by_id: str,
        split_mode: str,
        participant_ids: list[str],
        custom_shares_raw: dict[str, str] | None,
        existing_expense: Expense | None = None,
    ) -> tuple[str, dict[str, Decimal]]:
        valid_ids = {p.id for p in group.participants}
        if paid_by_id not in valid_ids:
            raise AppError("Please select who paid for this expense.")

        ordered_selected = [
            p.id for p in group.participants if p.id in set(participant_ids)
        ]
        if not ordered_selected:
            raise AppError("Choose at least one person to share this expense.")

        mode = (split_mode or "equal").strip().lower()
        if mode not in ("equal", "custom"):
            raise AppError("Split mode must be 'equal' or 'custom'.")

        if mode == "equal":
            if (
                existing_expense is not None
                and existing_expense.split_mode == "equal"
                and existing_expense.amount == amount
                and set(existing_expense.shares.keys()) == set(ordered_selected)
            ):
                return mode, existing_expense.shares

            shares = split_equally(
                amount,
                ordered_selected,
                group.currency,
                rotation_seed=len(group.expenses),
            )
            return mode, shares

        shares = validate_custom_shares(
            amount,
            custom_shares_raw or {},
            ordered_selected,
            group.currency,
        )
        return mode, shares

    def add_expense(
        self,
        group_id: str,
        description: str,
        amount_raw: str,
        date_str: str,
        paid_by_id: str,
        split_mode: str,
        participant_ids: list[str],
        custom_shares_raw: dict[str, str] | None = None,
    ) -> Group:
        clean_desc = (description or "").strip()
        if not clean_desc:
            raise AppError("Please describe what this expense was for.")
        iso_date = _validate_iso_date(date_str)

        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            try:
                amount = parse_decimal_amount(amount_raw, group.currency)
                mode, shares = self._resolve_shares(
                    group,
                    amount,
                    paid_by_id,
                    split_mode,
                    participant_ids,
                    custom_shares_raw,
                )
            except MoneyValidationError as exc:
                raise AppError(str(exc)) from exc

            now = _utc_now_iso()
            expense_id = _new_id("exp")

            conn.execute(
                """
                INSERT INTO expenses
                    (id, group_id, description, amount, date, paid_by_id, split_mode, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    expense_id,
                    group_id,
                    clean_desc,
                    decimal_to_plain_str(amount, group.currency),
                    iso_date,
                    paid_by_id,
                    mode,
                    now,
                    now,
                ),
            )
            for pid, share_amt in shares.items():
                conn.execute(
                    """
                    INSERT INTO expense_shares (expense_id, participant_id, amount)
                    VALUES (?, ?, ?)
                    """,
                    (
                        expense_id,
                        pid,
                        decimal_to_plain_str(share_amt, group.currency),
                    ),
                )
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (now, group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def update_expense(
        self,
        group_id: str,
        expense_id: str,
        description: str,
        amount_raw: str,
        date_str: str,
        paid_by_id: str,
        split_mode: str,
        participant_ids: list[str],
        custom_shares_raw: dict[str, str] | None = None,
    ) -> Group:
        clean_desc = (description or "").strip()
        if not clean_desc:
            raise AppError("Please describe what this expense was for.")
        iso_date = _validate_iso_date(date_str)

        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            existing = next(
                (e for e in group.expenses if e.id == expense_id), None
            )
            if existing is None:
                raise NotFoundError("Expense not found.")

            try:
                amount = parse_decimal_amount(amount_raw, group.currency)
                mode, shares = self._resolve_shares(
                    group,
                    amount,
                    paid_by_id,
                    split_mode,
                    participant_ids,
                    custom_shares_raw,
                    existing_expense=existing,
                )
            except MoneyValidationError as exc:
                raise AppError(str(exc)) from exc

            now = _utc_now_iso()
            conn.execute(
                """
                UPDATE expenses
                SET description = ?, amount = ?, date = ?, paid_by_id = ?, split_mode = ?, updated_at = ?
                WHERE id = ? AND group_id = ?
                """,
                (
                    clean_desc,
                    decimal_to_plain_str(amount, group.currency),
                    iso_date,
                    paid_by_id,
                    mode,
                    now,
                    expense_id,
                    group_id,
                ),
            )
            conn.execute(
                "DELETE FROM expense_shares WHERE expense_id = ?", (expense_id,)
            )
            for pid, share_amt in shares.items():
                conn.execute(
                    """
                    INSERT INTO expense_shares (expense_id, participant_id, amount)
                    VALUES (?, ?, ?)
                    """,
                    (
                        expense_id,
                        pid,
                        decimal_to_plain_str(share_amt, group.currency),
                    ),
                )
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (now, group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def delete_expense(self, group_id: str, expense_id: str) -> Group:
        with self._session() as conn:
            self._load_group_with_conn(conn, group_id)
            cur = conn.execute(
                "DELETE FROM expenses WHERE id = ? AND group_id = ?",
                (expense_id, group_id),
            )
            if cur.rowcount == 0:
                raise NotFoundError("Expense not found.")
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (_utc_now_iso(), group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def record_settlement(
        self,
        group_id: str,
        from_id: str,
        to_id: str,
        amount_raw: str,
        date_str: str | None = None,
    ) -> Group:
        iso_date = _validate_iso_date(date_str or _today_iso())

        with self._session() as conn:
            group = self._load_group_with_conn(conn, group_id)
            valid_ids = {p.id for p in group.participants}
            if from_id not in valid_ids or to_id not in valid_ids:
                raise AppError("Both participants must belong to this group.")
            if from_id == to_id:
                raise AppError("Sender and recipient must be different people.")

            try:
                amount = parse_decimal_amount(amount_raw, group.currency)
            except MoneyValidationError as exc:
                raise AppError(str(exc)) from exc

            now = _utc_now_iso()
            conn.execute(
                """
                INSERT INTO settlements (id, group_id, from_id, to_id, amount, date, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    _new_id("settle"),
                    group_id,
                    from_id,
                    to_id,
                    decimal_to_plain_str(amount, group.currency),
                    iso_date,
                    now,
                ),
            )
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (now, group_id),
            )
            return self._load_group_with_conn(conn, group_id)

    def delete_settlement(self, group_id: str, settlement_id: str) -> Group:
        with self._session() as conn:
            self._load_group_with_conn(conn, group_id)
            cur = conn.execute(
                "DELETE FROM settlements WHERE id = ? AND group_id = ?",
                (settlement_id, group_id),
            )
            if cur.rowcount == 0:
                raise NotFoundError("Recorded payment not found.")
            conn.execute(
                "UPDATE groups SET updated_at = ? WHERE id = ?",
                (_utc_now_iso(), group_id),
            )
            return self._load_group_with_conn(conn, group_id)
