"""Daily consumption per meter, in the meter's local calendar day."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from meterlog import store


def day_bounds(day, tz_name):
    tz = ZoneInfo(tz_name)
    start = datetime(day.year, day.month, day.day, tzinfo=tz)
    end = start + timedelta(days=1)
    end = datetime(end.year, end.month, end.day, tzinfo=tz)
    return int(start.timestamp()), int(end.timestamp())


def daily_total(conn, meter_id, day, tz_name):
    start, end = day_bounds(day, tz_name)
    return round(sum(kwh for _, kwh in store.readings_between(conn, meter_id, start, end)), 3)


def report(conn, meters, day: date):
    return {m: daily_total(conn, m, day, cfg["tz"]) for m, cfg in sorted(meters.items())}
