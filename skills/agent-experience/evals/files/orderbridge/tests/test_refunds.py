import io
import json
import os
import unittest
from unittest import mock

from orderbridge.jobs import refunds


class RefundsJobTest(unittest.TestCase):
    @mock.patch.dict(os.environ, {"SHOP_API_URL": "https://shop.example"})
    @mock.patch("orderbridge.erp.book_credit_note")
    @mock.patch("urllib.request.urlopen")
    def test_books_each_refund(self, urlopen, book):
        body = json.dumps([{"order_id": "S1", "amount_cents": 1299}]).encode()
        urlopen.return_value.__enter__.return_value = io.BytesIO(body)
        self.assertEqual(refunds.run("2026-01-01T00:00:00Z"), 1)
        book.assert_called_once_with("S1", 1299)


if __name__ == "__main__":
    unittest.main()
