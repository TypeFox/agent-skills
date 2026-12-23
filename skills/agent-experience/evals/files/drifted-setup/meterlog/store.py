"""SQLite storage. The only module that talks to the database."""

import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS readings (
    meter_id TEXT NOT NULL,
    ts INTEGER NOT NULL,          -- UTC epoch seconds
    kwh REAL NOT NULL,
    source_file TEXT NOT NULL,
    PRIMARY KEY (meter_id, ts)
);
"""

RETENTION_DAYS = 400


def connect(path):
    conn = sqlite3.connect(path)
    conn.executescript(SCHEMA)
    return conn


def insert_readings(conn, rows):
    """Insert (meter_id, ts, kwh, source_file) rows; duplicates are ignored."""
    with conn:
        cur = conn.executemany(
            "INSERT OR IGNORE INTO readings (meter_id, ts, kwh, source_file) VALUES (?, ?, ?, ?)",
            rows,
        )
    return cur.rowcount


def readings_between(conn, meter_id, start_ts, end_ts):
    cur = conn.execute(
        "SELECT ts, kwh FROM readings WHERE meter_id = ? AND ts >= ? AND ts < ? ORDER BY ts",
        (meter_id, start_ts, end_ts),
    )
    # Read everything here: an open cursor locks out a running import
    # (docs/exec-plans/completed/2026-09-batch-inserts.md).
    return cur.fetchall()


def prune(conn, now_ts):
    """Delete readings older than RETENTION_DAYS."""
    cutoff = now_ts - RETENTION_DAYS * 86400
    with conn:
        cur = conn.execute("DELETE FROM readings WHERE ts < ?", (cutoff,))
    return cur.rowcount
