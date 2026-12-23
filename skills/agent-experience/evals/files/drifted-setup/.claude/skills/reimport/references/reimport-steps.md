# Re-import steps

1. Download the vendor exports for the period, one file per meter and day.
2. `python3 -m meterlog.cli ingest exports/*.csv`
3. Compare `report` for the first and last day with the vendor portal.
4. A corrected reading with the same timestamp is not replaced by a
   re-import (duplicates are ignored); delete the affected rows first if the
   vendor corrected values, not gaps.
