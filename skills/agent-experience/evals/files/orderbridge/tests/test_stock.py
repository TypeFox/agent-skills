import unittest
from unittest import mock

from orderbridge.jobs import stock


class StockJobTest(unittest.TestCase):
    @mock.patch("orderbridge.shop.set_stock")
    @mock.patch("orderbridge.erp.stock_levels", return_value=[{"sku": "A", "available": 3}])
    def test_pushes_levels(self, _levels, set_stock):
        self.assertEqual(stock.run(), 1)
        set_stock.assert_called_once_with("A", 3)


if __name__ == "__main__":
    unittest.main()
