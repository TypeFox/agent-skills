# Plan: batch inserts

Status: completed 2026-09-30

## Goal

Import a 31-day export in under 5 seconds.

## Steps

- [x] Replace per-row `INSERT` with `executemany` in one transaction
- [x] Measure on the 31-day sample (41 s → 2.3 s)
- [x] Fix "database is locked" when `report` runs during an import
- [x] Regression test for the lock

## Progress log

- 2026-09-24: started; baseline 41 s.
- 2026-09-26: executemany in; 2.3 s. Tests green.
- 2026-09-30: lock fixed after review; done.

## Decisions

- One transaction per file, not per batch of 1,000: a failed file leaves
  nothing behind.
