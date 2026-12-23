"""Book shop refunds as credit notes in the ERP."""

import json
import os
import urllib.request

from orderbridge import erp


def _fetch_refunds(since):
    url = os.environ["SHOP_API_URL"].rstrip("/") + f"/refunds?since={since}"
    with urllib.request.urlopen(url) as resp:
        return json.loads(resp.read().decode())


def run(since):
    booked = 0
    for refund in _fetch_refunds(since) or []:
        erp.book_credit_note(refund["order_id"], refund["amount_cents"])
        booked += 1
    return booked
