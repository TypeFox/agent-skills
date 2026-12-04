import unittest
from unittest import mock

from orderbridge.jobs import cancellations


class CancellationsJobTest(unittest.TestCase):
    @mock.patch("orderbridge.erp.cancel_order")
    @mock.patch("orderbridge.shop.cancellations", return_value=[{"id": "S1"}, {"id": "S2"}])
    def test_cancels_each(self, _cancellations, cancel_order):
        self.assertEqual(cancellations.run("2026-01-01T00:00:00Z"), 2)
        cancel_order.assert_has_calls([mock.call("S1"), mock.call("S2")])


if __name__ == "__main__":
    unittest.main()
