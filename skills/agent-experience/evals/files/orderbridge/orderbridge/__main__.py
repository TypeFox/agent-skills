"""Run one job: python3 -m orderbridge <job> [since]."""

import sys

from orderbridge.jobs import cancellations, orders, refunds, stock

JOBS = {
    "orders": orders.run,
    "cancellations": cancellations.run,
    "refunds": refunds.run,
    "stock": stock.run,
}


def main(argv):
    if len(argv) < 2 or argv[1] not in JOBS:
        print(f"usage: python3 -m orderbridge {{{'|'.join(JOBS)}}} [since]", file=sys.stderr)
        return 2
    since = argv[2] if len(argv) > 2 else "1970-01-01T00:00:00Z"
    print(f"{argv[1]}: {JOBS[argv[1]](since)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
