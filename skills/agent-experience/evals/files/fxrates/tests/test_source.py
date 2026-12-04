import unittest
from decimal import Decimal
from pathlib import Path

from fxrates import source

XML = (Path(__file__).parent / "data" / "eurofxref-daily.xml").read_bytes()


class SourceTest(unittest.TestCase):
    def test_parse(self):
        day, table = source.parse(XML)
        self.assertEqual(day, "2026-12-03")
        self.assertEqual(table["USD"], Decimal("1.0832"))
        self.assertEqual(table["EUR"], Decimal("1"))

    def test_rates_uses_fetch(self):
        day, _ = source.rates(fetch=lambda: XML)
        self.assertEqual(day, "2026-12-03")


if __name__ == "__main__":
    unittest.main()
