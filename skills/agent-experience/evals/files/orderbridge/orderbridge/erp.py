"""Calls to the ERP API."""

import os

from orderbridge import http


def _base():
    return os.environ["ERP_API_URL"], os.environ["ERP_API_TOKEN"]


def create_order(order):
    url, token = _base()
    return http.post(url, "/sales-orders", token, order)


def cancel_order(shop_order_id):
    """Cancel the sales order that was created for the given shop order."""
    url, token = _base()
    return http.post(url, f"/sales-orders/{shop_order_id}/cancel", token, {})


def book_credit_note(shop_order_id, amount_cents):
    url, token = _base()
    payload = {"order": shop_order_id, "amount_cents": amount_cents}
    return http.post(url, "/credit-notes", token, payload)


def stock_levels():
    url, token = _base()
    return http.get(url, "/stock", token)
