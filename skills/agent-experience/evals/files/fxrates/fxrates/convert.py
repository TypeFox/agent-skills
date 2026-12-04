"""Conversion via EUR cross rates."""

from decimal import ROUND_HALF_EVEN, Decimal

from fxrates import source

ZERO_DECIMAL_CURRENCIES = {"JPY", "ISK"}


def minor_unit(currency):
    return Decimal("1") if currency in ZERO_DECIMAL_CURRENCIES else Decimal("0.01")


def convert(amount, from_ccy, to_ccy, fetch=None):
    """Convert ``amount`` (Decimal) from one currency to another."""
    if not isinstance(amount, Decimal):
        raise TypeError("amount must be a Decimal")
    _, table = source.rates(fetch) if fetch else source.rates()
    for ccy in (from_ccy, to_ccy):
        if ccy not in table:
            raise KeyError(f"no ECB reference rate for {ccy}")
    in_eur = amount / table[from_ccy]
    result = in_eur * table[to_ccy]
    return result.quantize(minor_unit(to_ccy), rounding=ROUND_HALF_EVEN)
