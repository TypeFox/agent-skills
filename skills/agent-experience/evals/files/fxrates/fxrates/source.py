"""The ECB daily reference rates.

The ECB publishes one set of euro reference rates per TARGET business day,
normally around 16:00 CET. Every call to ``rates()`` fetches and parses the
current file.
"""

import urllib.request
import xml.etree.ElementTree as ET
from decimal import Decimal

ECB_DAILY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"
_NS = {"ecb": "http://www.ecb.int/vocabulary/2002-08-01/eurofxref"}


def fetch_xml(url=ECB_DAILY_URL, timeout=10):
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return resp.read()


def parse(xml_bytes):
    """Return (date string, {currency: Decimal rate per 1 EUR})."""
    root = ET.fromstring(xml_bytes)
    day = root.find(".//ecb:Cube[@time]", _NS)
    if day is None:
        raise ValueError("no rates in ECB file")
    table = {"EUR": Decimal("1")}
    for cube in day.findall("ecb:Cube", _NS):
        table[cube.get("currency")] = Decimal(cube.get("rate"))
    return day.get("time"), table


def rates(fetch=fetch_xml):
    """Fetch and parse today's reference rates."""
    return parse(fetch())
