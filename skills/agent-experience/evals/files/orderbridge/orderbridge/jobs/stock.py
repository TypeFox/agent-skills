"""Push ERP stock levels to the shop."""

from orderbridge import erp, shop


def run(since=None):
    updated = 0
    for item in erp.stock_levels() or []:
        shop.set_stock(item["sku"], item["available"])
        updated += 1
    return updated
