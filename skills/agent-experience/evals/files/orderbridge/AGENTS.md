# AGENTS.md

orderbridge moves orders, cancellations, refunds and stock levels between the
web shop API and the ERP API. Each job is one module under `orderbridge/jobs/`.

## Commands

- `make test` — unit tests (stdlib unittest, no network)
- `make lint` — ruff
- Single test module: `python3 -m unittest tests.test_orders`

## Layout

- `orderbridge/http.py` — the HTTP wrapper: auth header, timeouts, retries
- `orderbridge/shop.py`, `orderbridge/erp.py` — typed calls to each API
- `orderbridge/jobs/` — one module per job, registered in `orderbridge/__main__.py`
- `tests/` — tests patch `orderbridge.http`; nothing talks to the network

## Rules

- All outbound HTTP goes through `orderbridge/http.py`. Never call
  `urllib.request` directly: the wrapper adds the auth header, the timeout
  and the retries, and the APIs reject requests without them.
- Amounts are integer cents everywhere. Never use floats for money.
- A new job needs a test module under `tests/` and a line in `JOBS` in
  `orderbridge/__main__.py`.

## Done means

`make lint` and `make test` pass.
