# Daily report

## Intent

Facility managers check each site's consumption per day, as their own
calendar shows it.

## Promises

- `report YYYY-MM-DD` prints one line per meter in `meters.toml`, sorted by
  meter id, with the kWh total for that day.
- The day is the meter's local calendar day, from 00:00 to 24:00 in its time
  zone, so a DST day has 23 or 25 hours of readings.
- Totals are rounded to three decimals.
- Readings are kept for 365 days; a report for an older day shows 0.000.

## Non-promises

- No interpolation of missing readings: a gap in the export is a gap in the
  total.
