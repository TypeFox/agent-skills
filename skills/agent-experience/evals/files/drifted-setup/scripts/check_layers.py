"""Layer check: report must not import ingest, and only store may import sqlite3.

Run via `make check-layers` (part of `make check`).
"""

import ast
import glob
import sys

RULES = {
    "report.py": {"meterlog.ingest", "ingest"},
}


def imports_of(path):
    tree = ast.parse(open(path).read(), path)
    names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom):
            names.add(node.module or "")
            names.update(f"{node.module}.{a.name}" for a in node.names)
    return names


def main():
    failures = []
    for path in sorted(glob.glob("src/meterlog/*.py")):
        name = path.rsplit("/", 1)[-1]
        found = imports_of(path)
        for banned in RULES.get(name, ()):
            if banned in found:
                failures.append(f"{path}: imports {banned}; report reads through meterlog.store")
        if name != "store.py" and "sqlite3" in found:
            failures.append(f"{path}: imports sqlite3; only meterlog/store.py talks to SQLite")
    for line in failures:
        print(line, file=sys.stderr)
    if failures:
        return 1
    print("layers OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
