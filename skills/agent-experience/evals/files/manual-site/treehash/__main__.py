"""python3 -m treehash DIR [--algorithm NAME] [--exclude GLOB ...] [--check HASH]"""

import argparse
import sys

from treehash import config
from treehash.core import ALGORITHMS, hash_tree


def main(argv=None):
    parser = argparse.ArgumentParser(prog="treehash")
    parser.add_argument("dir")
    parser.add_argument("--algorithm", choices=ALGORITHMS)
    parser.add_argument("--exclude", action="append", default=[], metavar="GLOB")
    parser.add_argument("--check", metavar="HASH", help="exit 1 if the hash differs")
    args = parser.parse_args(argv)
    cfg = config.load(args.dir)
    algorithm = args.algorithm or cfg["algorithm"]
    digest = hash_tree(args.dir, algorithm, tuple(cfg["exclude"]) + tuple(args.exclude))
    if args.check is not None:
        if digest != args.check:
            print(f"mismatch: {digest}", file=sys.stderr)
            return 1
        return 0
    print(digest)
    return 0


if __name__ == "__main__":
    sys.exit(main())
