import unittest
from unittest import mock

from orderbridge.jobs import orders


class OrdersJobTest(unittest.TestCase):
    @mock.patch("orderbridge.erp.create_order")
    @mock.patch("orderbridge.shop.new_orders")
    def test_copies_each_new_order(self, new_orders, create_order):
        new_orders.return_value = [
            {
                "id": "S1",
                "customer_id": "C9",
                "lines": [{"sku": "A", "qty": 2, "price_cents": 450}],
            },
        ]
        self.assertEqual(orders.run("2026-01-01T00:00:00Z"), 1)
        sent = create_order.call_args.args[0]
        self.assertEqual(sent["shop_order_id"], "S1")
        self.assertEqual(sent["lines"], [{"sku": "A", "qty": 2, "price_cents": 450}])

    @mock.patch("orderbridge.erp.create_order")
    @mock.patch("orderbridge.shop.new_orders", return_value=None)
    def test_no_orders(self, _new_orders, create_order):
        self.assertEqual(orders.run("2026-01-01T00:00:00Z"), 0)
        create_order.assert_not_called()


if __name__ == "__main__":
    unittest.main()
