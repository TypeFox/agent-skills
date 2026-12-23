import unittest
from decimal import Decimal
from pathlib import Path

from fxrates import convert

XML = (Path(__file__).parent / "data" / "eurofxref-daily.xml").read_bytes()


def fetch():
    return XML


class ConvertTest(unittest.TestCase):
    def test_cross_rate(self):
        self.assertEqual(convert(Decimal("100"), "USD", "CHF", fetch=fetch), Decimal("86.89"))

    def test_zero_decimal_target(self):
        self.assertEqual(convert(Decimal("10"), "EUR", "JPY", fetch=fetch), Decimal("1614"))

    def test_float_rejected(self):
        with self.assertRaises(TypeError):
            convert(100.0, "USD", "CHF", fetch=fetch)

    def test_unknown_currency(self):
        with self.assertRaises(KeyError):
            convert(Decimal("1"), "USD", "XYZ", fetch=fetch)


if __name__ == "__main__":
    unittest.main()
