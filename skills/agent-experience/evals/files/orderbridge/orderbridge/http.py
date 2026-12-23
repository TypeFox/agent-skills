"""The one place that talks HTTP.

Every request gets the bearer token, a timeout, and up to three retries on
5xx responses and connection errors. Callers pass a base URL and a token;
``shop.py`` and ``erp.py`` wrap this module for their API.
"""

import json
import time
import urllib.error
import urllib.request

TIMEOUT_SECONDS = 10
RETRIES = 3
BACKOFF_SECONDS = 0.5


class ApiError(Exception):
    """A request failed for good: a 4xx, or a 5xx after all retries."""

    def __init__(self, status, url, body=""):
        super().__init__(f"{status} from {url}: {body[:200]}")
        self.status = status
        self.url = url


def request(method, base_url, path, token, payload=None):
    """Send one JSON request and return the decoded JSON response."""
    url = base_url.rstrip("/") + path
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    last_error = None
    for attempt in range(RETRIES):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
                body = resp.read().decode()
                return json.loads(body) if body else None
        except urllib.error.HTTPError as err:
            if err.code < 500:
                raise ApiError(err.code, url, err.read().decode(errors="replace")) from err
            last_error = ApiError(err.code, url)
        except urllib.error.URLError as err:
            last_error = ApiError(0, url, str(err.reason))
        time.sleep(BACKOFF_SECONDS * (attempt + 1))
    raise last_error


def get(base_url, path, token):
    return request("GET", base_url, path, token)


def post(base_url, path, token, payload):
    return request("POST", base_url, path, token, payload)
