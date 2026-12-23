import tempfile
import unittest
from pathlib import Path

from meterlog import ingest, store

DATA = Path(__file__).parent / "data"
METERS = {"M-1001": {"tz": "Europe/Berlin"}, "M-1002": {"tz": "Europe/Berlin"}}


class IngestTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.conn = store.connect(str(Path(self.tmp.name) / "t.sqlite"))

    def tearDown(self):
        self.conn.close()
        self.tmp.cleanup()

    def test_local_time_to_utc_epoch(self):
        # 2026-10-26 12:00 in Berlin is CET (UTC+1): 11:00 UTC
        self.assertEqual(ingest.to_epoch("2026-10-26 12:00", "Europe/Berlin"), 1793012400)

    def test_ambiguous_time_takes_first_occurrence(self):
        # 2026-10-25 02:30 happens twice in Berlin; fold=0 is the CEST one (UTC+2)
        self.assertEqual(ingest.to_epoch("2026-10-25 02:30", "Europe/Berlin"), 1792888200)

    def test_reimport_is_idempotent(self):
        path = DATA / "export-2026-10-26.csv"
        self.assertEqual(ingest.ingest(self.conn, path, METERS), 4)
        self.assertEqual(ingest.ingest(self.conn, path, METERS), 0)

    def test_same_reading_from_renamed_file_is_a_duplicate(self):
        src = DATA / "export-2026-10-26.csv"
        renamed = Path(self.tmp.name) / "portal-reexport.csv"
        renamed.write_text(src.read_text())
        ingest.ingest(self.conn, src, METERS)
        self.assertEqual(ingest.ingest(self.conn, renamed, METERS), 0)

    def test_unknown_meter(self):
        bad = Path(self.tmp.name) / "bad.csv"
        bad.write_text("meter;time;kwh\nM-9;2026-10-26 00:00;1\n")
        with self.assertRaises(ValueError):
            ingest.parse_file(bad, METERS)


if __name__ == "__main__":
    unittest.main()
