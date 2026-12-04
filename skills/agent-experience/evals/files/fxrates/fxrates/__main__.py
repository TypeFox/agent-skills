"""python3 -m fxrates AMOUNT FROM TO"""

import sys
from decimal import Decimal, InvalidOperation

from fxrates import convert


def main(argv):
    if len(argv) != 4:
        print("usage: python3 -m fxrates AMOUNT FROM TO", file=sys.stderr)
        return 2
    try:
        amount = Decimal(argv[1])
    except InvalidOperation:
        print(f"not an amount: {argv[1]}", file=sys.stderr)
        return 2
    print(convert(amount, argv[2].upper(), argv[3].upper()))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
