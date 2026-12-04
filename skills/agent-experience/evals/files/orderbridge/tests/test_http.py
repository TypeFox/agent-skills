import io
import json
import unittest
import urllib.error
from unittest import mock

from orderbridge import http


class HttpTest(unittest.TestCase):
    @mock.patch("orderbridge.http.urllib.request.urlopen")
    def test_sends_bearer_token(self, urlopen):
        urlopen.return_value.__enter__.return_value = io.BytesIO(json.dumps({"ok": 1}).encode())
        self.assertEqual(http.get("https://api.example/", "/x", "T"), {"ok": 1})
        sent = urlopen.call_args.args[0]
        self.assertEqual(sent.get_header("Authorization"), "Bearer T")
        self.assertEqual(sent.full_url, "https://api.example/x")

    @mock.patch("orderbridge.http.time.sleep")
    @mock.patch("orderbridge.http.urllib.request.urlopen")
    def test_retries_5xx_then_gives_up(self, urlopen, _sleep):
        urlopen.side_effect = urllib.error.HTTPError("u", 503, "busy", {}, io.BytesIO(b""))
        with self.assertRaises(http.ApiError):
            http.get("https://api.example", "/x", "T")
        self.assertEqual(urlopen.call_count, http.RETRIES)

    @mock.patch("orderbridge.http.urllib.request.urlopen")
    def test_4xx_is_not_retried(self, urlopen):
        urlopen.side_effect = urllib.error.HTTPError("u", 401, "no", {}, io.BytesIO(b"denied"))
        with self.assertRaises(http.ApiError) as ctx:
            http.get("https://api.example", "/x", "T")
        self.assertEqual(ctx.exception.status, 401)
        self.assertEqual(urlopen.call_count, 1)


if __name__ == "__main__":
    unittest.main()
