# Ingest pipeline

## Context

Meter vendors export readings as semicolon-separated CSV with a decimal
comma, one file per export, timestamps in the meter's local wall-clock time
without an offset. We import every export, including re-exports of periods
we already have.

## Mechanism

1. `parse_file` reads the CSV, looks up the meter's `tz` in `meters.toml`,
   and converts each local timestamp to UTC epoch seconds.
2. An ambiguous local time — the repeated hour when daylight saving time
   ends — resolves to its first occurrence (`fold=0`). Vendor exports do
   not mark which occurrence they mean, and the first one matches the
   vendor portal's own charts.
3. Rows are inserted with `INSERT OR IGNORE` on the primary key
   (meter_id, ts, source_file), so importing the same file twice adds nothing.

## Invariants

- Stored timestamps are UTC epoch seconds; local time never reaches the
  database.
- An unknown meter id fails the whole file; nothing from that file is
  stored.
- Readings older than 400 days are pruned.

## Alternatives considered

- Storing local time with a zone column: rejected, every query would need
  the zone and DST arithmetic.
- Rejecting ambiguous timestamps: rejected, every autumn export would fail.

## Amendments

- 2026-09-24 — Started batching inserts. Plan in
  `docs/exec-plans/active/batch-inserts.md`.
- 2026-09-26 — Batch inserts done: `executemany` in one transaction per file.
  Import of the 31-day sample went from 41 s to 2.3 s. `make check` green,
  23 tests.
- 2026-09-30 — Session 2 on batching: first attempt hit "database is locked"
  because the report command held a read transaction; fixed by closing the
  cursor in `readings_between`. Reviewer asked for a regression test; added.
- 2026-10-02 — Verified the design doc against the code; trust label set to
  verified.
- 2026-10-10 — Dedup key changed from (meter_id, ts, source_file) to
  (meter_id, ts): re-exports from the vendor portal get new file names, so
  the old key stored every re-exported reading twice. `source_file` stays as
  a column for tracing.
- 2026-10-11 — Ran the migration on staging: 18,412 duplicate rows removed.
  `make check` green, 26 tests.
- 2026-10-20 — Investigated a report mismatch for M-1002 on 2026-10-19;
  turned out to be a vendor export gap, not our bug. No change.
