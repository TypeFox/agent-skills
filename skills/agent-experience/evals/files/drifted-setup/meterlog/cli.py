"""python3 -m meterlog.cli ingest FILE... | report YYYY-MM-DD | prune"""

import sys
import time
from datetime import date

from meterlog import ingest, report, store

DB = "meterlog.sqlite"


def main(argv):
    if len(argv) < 2:
        print(__doc__, file=sys.stderr)
        return 2
    meters = ingest.load_meters()
    conn = store.connect(DB)
    cmd = argv[1]
    if cmd == "ingest":
        for path in argv[2:]:
            print(f"{path}: {ingest.ingest(conn, path, meters)} new readings")
    elif cmd == "report":
        for meter, kwh in report.report(conn, meters, date.fromisoformat(argv[2])).items():
            print(f"{meter}\t{kwh:.3f} kWh")
    elif cmd == "prune":
        print(f"pruned {store.prune(conn, int(time.time()))} readings")
    else:
        print(__doc__, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
