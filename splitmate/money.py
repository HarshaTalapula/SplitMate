from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
import re


@dataclass(frozen=True)
class CurrencyInfo:
    code: str
    symbol: str
    name: str
    decimals: int
    example: str

    @property
    def step(self) -> Decimal:
        return Decimal("1") if self.decimals == 0 else Decimal("10") ** (-self.decimals)

    @property
    def scale(self) -> int:
        return 10 ** self.decimals


CURRENCIES: dict[str, CurrencyInfo] = {
    "USD": CurrencyInfo("USD", "$", "US Dollar", 2, "24.50"),
    "EUR": CurrencyInfo("EUR", "€", "Euro", 2, "24.50"),
    "GBP": CurrencyInfo("GBP", "£", "British Pound", 2, "24.50"),
    "INR": CurrencyInfo("INR", "₹", "Indian Rupee", 2, "450.00"),
    "CAD": CurrencyInfo("CAD", "CA$", "Canadian Dollar", 2, "24.50"),
    "AUD": CurrencyInfo("AUD", "A$", "Australian Dollar", 2, "24.50"),
    "JPY": CurrencyInfo("JPY", "¥", "Japanese Yen", 0, "2500"),
}

CURRENCY_LIST: list[CurrencyInfo] = list(CURRENCIES.values())
MAX_AMOUNT = Decimal("1000000000")
_VALID_NUMBER_RE = re.compile(r"^-?(?:\d+(?:\.\d*)?|\.\d+)$")


class MoneyValidationError(ValueError):
    """Raised when a currency amount cannot be parsed or fails precision checks."""


def get_currency_info(code: str) -> CurrencyInfo:
    upper = (code or "").strip().upper()
    if upper not in CURRENCIES:
        raise MoneyValidationError(f"Unsupported currency: {code}")
    return CURRENCIES[upper]


def parse_decimal_amount(
    raw_value: str | int | float | Decimal,
    currency_code: str,
    *,
    allow_zero: bool = False,
) -> Decimal:
    """Parse a user-supplied amount into an exact quantized Decimal."""
    info = get_currency_info(currency_code)
    text = str(raw_value).strip().replace(",", "").replace(" ", "")

    if not text:
        raise MoneyValidationError("Please enter an amount.")

    if text.startswith("-"):
        raise MoneyValidationError("Amounts cannot be negative.")

    if text.endswith("."):
        raise MoneyValidationError(
            "Please finish entering the decimal digits after the dot."
        )

    if not _VALID_NUMBER_RE.match(text):
        raise MoneyValidationError(
            f"Please enter a valid number (for example, {info.example})."
        )

    if info.decimals == 0 and "." in text:
        raise MoneyValidationError(
            f"{info.name} ({info.symbol}) uses whole numbers without decimals."
        )

    try:
        value = Decimal(text)
    except InvalidOperation as exc:
        raise MoneyValidationError(
            f"Please enter a valid number (for example, {info.example})."
        ) from exc

    if not value.is_finite():
        raise MoneyValidationError("Please enter a valid finite number.")

    exponent = value.as_tuple().exponent
    if isinstance(exponent, int) and exponent < -info.decimals:
        raise MoneyValidationError(
            f"Please use at most {info.decimals} decimal places (for example, {info.example})."
        )

    quantized = value.quantize(info.step)

    if quantized > MAX_AMOUNT:
        raise MoneyValidationError("That amount is too large.")

    if not allow_zero and quantized <= Decimal("0"):
        raise MoneyValidationError("Please enter an amount greater than 0.")

    return quantized


def decimal_to_minor(amount: Decimal, currency_code: str) -> int:
    info = get_currency_info(currency_code)
    return int((amount.quantize(info.step) * info.scale).to_integral_exact())


def minor_to_decimal(minor: int, currency_code: str) -> Decimal:
    info = get_currency_info(currency_code)
    return (Decimal(minor) / Decimal(info.scale)).quantize(info.step)


def format_money(amount: Decimal, currency_code: str) -> str:
    """Format an exact Decimal in the selected currency (e.g. '$24.50', '-$5.00')."""
    info = get_currency_info(currency_code)
    quantized = amount.quantize(info.step)
    sign = "-" if quantized < 0 else ""
    abs_val = abs(quantized)
    if info.decimals == 0:
        return f"{sign}{info.symbol}{int(abs_val):,}"
    return f"{sign}{info.symbol}{abs_val:,.{info.decimals}f}"


def decimal_to_plain_str(amount: Decimal, currency_code: str) -> str:
    info = get_currency_info(currency_code)
    quantized = amount.quantize(info.step)
    if info.decimals == 0:
        return str(int(quantized))
    return f"{quantized:.{info.decimals}f}"


def split_equally(
    total: Decimal,
    participant_ids: list[str],
    currency_code: str,
    rotation_seed: int = 0,
) -> dict[str, Decimal]:
    """
    Split `total` evenly across `participant_ids`, distributing indivisible
    remainder units fairly (1 minor unit each) starting at `rotation_seed`.
    Guarantees sum(shares.values()) == total.
    """
    unique_ids: list[str] = []
    seen: set[str] = set()
    for pid in participant_ids:
        if pid not in seen:
            seen.add(pid)
            unique_ids.append(pid)

    if not unique_ids:
        raise MoneyValidationError("Choose at least one person to share this expense.")

    total_minor = decimal_to_minor(total, currency_code)
    count = len(unique_ids)
    base_minor, remainder = divmod(total_minor, count)
    start = rotation_seed % count

    minor_shares = [base_minor] * count
    for offset in range(remainder):
        minor_shares[(start + offset) % count] += 1

    return {
        pid: minor_to_decimal(minor_shares[idx], currency_code)
        for idx, pid in enumerate(unique_ids)
    }


def validate_custom_shares(
    total: Decimal,
    raw_shares: dict[str, str | int | float | Decimal],
    selected_ids: list[str],
    currency_code: str,
) -> dict[str, Decimal]:
    """Parse and validate custom share values so their sum equals `total`."""
    if not selected_ids:
        raise MoneyValidationError("Choose at least one person to share this expense.")

    info = get_currency_info(currency_code)
    parsed: dict[str, Decimal] = {}
    assigned = Decimal("0").quantize(info.step)

    for pid in selected_ids:
        raw = raw_shares.get(pid, "0")
        text = str(raw).strip()
        if text == "":
            share_val = Decimal("0").quantize(info.step)
        else:
            share_val = parse_decimal_amount(text, currency_code, allow_zero=True)
        parsed[pid] = share_val
        assigned += share_val

    diff = total.quantize(info.step) - assigned
    if diff > 0:
        raise MoneyValidationError(
            f"Custom shares need to match the expense total ({format_money(diff, currency_code)} still left to assign)."
        )
    if diff < 0:
        raise MoneyValidationError(
            f"Custom shares need to match the expense total ({format_money(abs(diff), currency_code)} over the expense total)."
        )

    return parsed
