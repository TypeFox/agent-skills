"""Copy new shop orders into the ERP."""

from orderbridge import erp, shop


def run(since):
    created = 0
    for order in shop.new_orders(since) or []:
        erp.create_order(
            {
                "shop_order_id": order["id"],
                "customer": order["customer_id"],
                "lines": [
                    {"sku": line["sku"], "qty": line["qty"], "price_cents": line["price_cents"]}
                    for line in order["lines"]
                ],
            }
        )
        created += 1
    return created
