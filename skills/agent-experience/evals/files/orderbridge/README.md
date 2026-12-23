# orderbridge

Nightly jobs that move data between our web shop and the ERP: new orders,
cancellations, refunds, and stock levels.

## Running

```sh
python3 -m orderbridge <job>      # e.g. python3 -m orderbridge orders
```

Jobs read `SHOP_API_URL`, `SHOP_API_TOKEN`, `ERP_API_URL` and
`ERP_API_TOKEN` from the environment.

## Development

```sh
make test
make lint
```
