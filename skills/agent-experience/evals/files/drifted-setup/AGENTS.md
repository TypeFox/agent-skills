# AGENTS.md

meterlog imports smart-meter readings from vendor CSV exports into SQLite and
reports daily consumption per meter. Python 3.11+, stdlib only.

## Commands

- `make check` — lint, layer check, tests; run before you finish
- `make test` — unit tests only
- One test module: `python3 -m unittest tests.test_ingest`
- `python3 -m meterlog.cli ingest FILE...` / `report YYYY-MM-DD` / `prune`

## Layout

- `meterlog/ingest.py` — CSV import, local time → UTC
- `meterlog/store.py` — SQLite schema and queries
- `meterlog/report.py` — daily totals
- `meters.toml` — one table per meter: site and time zone

## Rules

- Timestamps are stored as UTC epoch seconds. Vendor CSVs carry local wall-clock
  time without an offset; ingest converts it using the meter's `tz` from
  `meters.toml`. Never store local time.
- Only `meterlog/store.py` talks to SQLite.
- Readings are deduplicated on (meter_id, ts), so re-importing a file is safe.
- Readings older than 400 days are deleted by `meterlog prune`.

## Definition of done

- Done means: `make check` passes locally with output shown.
- A bugfix includes a regression test.
- A structural change (a module added or moved, a new dependency between modules) updates its `docs/ARCHITECTURE.md` entry.
- A change to intended behaviour updates its spec under `docs/product-specs/` in the same change.
- A change that alters a design adds a dated amendment to its design doc: the delta and the decision, a line or two.
- An architectural decision no accepted ADR covers is proposed to the user as an ADR before the implementation; only their confirmation creates it.
- Work that spans sessions runs from a plan in `docs/exec-plans/active/`; its progress, measurements, verification output and review decisions go there and nowhere else.
- A fact lives in one doc; everywhere else, point to it — a second copy drifts.
- If reality contradicts this file or docs/, fix the doc as part of the change — never silently work around it.

## Pointers

- `docs/ARCHITECTURE.md` — where things live, what may depend on what, structural invariants; names and points, never explains a mechanism or a reason.
- `docs/exec-plans/` — work that spans sessions gets a plan in `active/`, with its progress and decision logs, and moves to `completed/` when done.
- `docs/product-specs/index.md` — one spec per capability: intent, promises, non-promises.
- `docs/design-docs/index.md` — one doc per system: mechanism, invariants, rejected alternatives; the index entry is the link and the trust label, nothing else.
- `.claude/skills/` — procedures: adding a meter, re-importing a period.
