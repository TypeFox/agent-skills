# Architecture

## Modules

| Module | Purpose |
|---|---|
| `meterlog/ingest.py` | Parse vendor CSV exports, convert local time to UTC epoch seconds |
| `meterlog/store.py` | SQLite schema, inserts, queries, pruning |
| `meterlog/report.py` | Daily totals per meter in the meter's local calendar day |
| `meterlog/cli.py` | Command line: ingest, report, prune |

## Dependencies

`cli` → `ingest`, `report`, `store`. `ingest` → `store`. `report` → `store`.
`report` never imports `ingest`. Enforced by `scripts/check_layers.py`.

## Invariants

- Only `store` imports `sqlite3`.
- Readings older than 400 days are pruned (`store.RETENTION_DAYS`).
