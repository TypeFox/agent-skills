"""Import vendor CSV exports.

Vendor files carry local wall-clock time without an offset, in the meter's
time zone from meters.toml. We convert to UTC epoch seconds on the way in.
An ambiguous local time (the repeated hour when DST ends) resolves to its
first occurrence (fold=0).
"""

import csv
import tomllib
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from meterlog import store


def load_meters(path="meters.toml"):
    return tomllib.loads(Path(path).read_text())["meters"]


def to_epoch(local_text, tz_name):
    naive = datetime.strptime(local_text, "%Y-%m-%d %H:%M")
    aware = naive.replace(tzinfo=ZoneInfo(tz_name), fold=0)
    return int(aware.timestamp())


def parse_file(csv_path, meters):
    rows = []
    with open(csv_path, newline="") as fh:
        for rec in csv.DictReader(fh, delimiter=";"):
            meter = rec["meter"]
            if meter not in meters:
                raise ValueError(f"{csv_path}: unknown meter {meter}; add it to meters.toml")
            ts = to_epoch(rec["time"], meters[meter]["tz"])
            kwh = float(rec["kwh"].replace(",", "."))
            rows.append((meter, ts, kwh, Path(csv_path).name))
    return rows


def ingest(conn, csv_path, meters):
    """Import one file; returns the number of new readings."""
    return store.insert_readings(conn, parse_file(csv_path, meters))
