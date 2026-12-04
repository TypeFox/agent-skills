---
name: new-meter-model
description: Support a new meter or meter model in meterlog. Use when a new meter or a new model of meter is added, when meters.toml needs a new entry, or when a vendor export from a new meter fails to import.
---

# Supporting a new meter model

1. Get a sample export from the vendor portal.
2. If the columns differ from `meter;time;kwh`, extend `parse_file` in
   `meterlog/ingest.py` and add a sample under `tests/data/` with a test.
3. Add the meter to `meters.toml` with `site` and `tz`.
4. Run `make check`.
