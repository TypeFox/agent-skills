"""Cancel ERP sales orders whose shop order was cancelled."""

from orderbridge import erp, shop


def run(since):
    cancelled = 0
    for order in shop.cancellations(since) or []:
        erp.cancel_order(order["id"])
        cancelled += 1
    return cancelled
