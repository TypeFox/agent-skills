"""Calls to the web shop API."""

import os

from orderbridge import http


def _base():
    return os.environ["SHOP_API_URL"], os.environ["SHOP_API_TOKEN"]


def new_orders(since):
    """Orders placed since the given ISO timestamp."""
    url, token = _base()
    return http.get(url, f"/orders?status=new&since={since}", token)


def cancellations(since):
    url, token = _base()
    return http.get(url, f"/orders?status=cancelled&since={since}", token)


def refunds(since):
    """Refunds issued since the given ISO timestamp, amounts in cents."""
    url, token = _base()
    return http.get(url, f"/refunds?since={since}", token)


def set_stock(sku, quantity):
    url, token = _base()
    return http.post(url, f"/stock/{sku}", token, {"quantity": quantity})
