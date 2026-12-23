import tempfile
import unittest
from datetime import date
from pathlib import Path

from meterlog import ingest, report, store

DATA = Path(__file__).parent / "data"
METERS = {"M-1001": {"tz": "Europe/Berlin"}, "M-1002": {"tz": "Europe/Berlin"}}


class ReportTest(unittest.TestCase):
    def test_daily_totals_in_local_day(self):
        with tempfile.TemporaryDirectory() as tmp:
            conn = store.connect(str(Path(tmp) / "t.sqlite"))
            ingest.ingest(conn, DATA / "export-2026-10-26.csv", METERS)
            totals = report.report(conn, METERS, date(2026, 10, 26))
            conn.close()
        self.assertEqual(totals, {"M-1001": 4.25, "M-1002": 0.4})

    def test_prune_keeps_400_days(self):
        with tempfile.TemporaryDirectory() as tmp:
            conn = store.connect(str(Path(tmp) / "t.sqlite"))
            now = 1793012400
            store.insert_readings(conn, [
                ("M-1001", now - 401 * 86400, 1.0, "old.csv"),
                ("M-1001", now - 399 * 86400, 1.0, "recent.csv"),
            ])
            self.assertEqual(store.prune(conn, now), 1)
            conn.close()


if __name__ == "__main__":
    unittest.main()
