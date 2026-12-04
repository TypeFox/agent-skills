# Plan: dedup key without source_file

Status: completed 2026-10-11

## Goal

Stop storing re-exported readings twice.

## Steps

- [x] Change the primary key to (meter_id, ts)
- [x] Migration: delete duplicates keeping the earliest source_file
- [x] Test: the same reading from a renamed file is a duplicate
- [x] Run the migration on staging (18,412 rows removed)

## Progress log

- 2026-10-09: confirmed with the vendor that re-exports get new file names.
- 2026-10-10: key changed, test added.
- 2026-10-11: staging migrated; done.
