---
name: add-meter
description: Add a new meter to meterlog. Use when a new meter is installed or when the user asks to add a meter, register a meter, or support a new meter.
---

# Adding a meter

1. Add a `[meters.<id>]` table to `meters.toml` with `site` and `tz`
   (an IANA zone name such as `Europe/Berlin`).
2. Import one of the meter's exports: `python3 -m meterlog.cli ingest FILE`.
3. Check the day's total with `python3 -m meterlog.cli report YYYY-MM-DD`
   against the vendor portal.
