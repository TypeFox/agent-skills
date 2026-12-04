"""Hash a directory tree independent of file order, timestamps and modes."""

import fnmatch
import hashlib
from pathlib import Path

ALGORITHMS = ("sha256", "blake2b")


def iter_files(root, excludes=()):
    """Yield (posix relative path, Path) for every file, sorted by path."""
    root = Path(root)
    found = []
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(root).as_posix()
        if any(fnmatch.fnmatch(rel, pattern) for pattern in excludes):
            continue
        found.append((rel, path))
    return sorted(found)


def hash_tree(root, algorithm="sha256", excludes=()):
    """Return the hex digest of the tree under ``root``.

    Each file contributes its relative path, a NUL byte, its content digest
    and a newline, in sorted path order.
    """
    if algorithm not in ALGORITHMS:
        raise ValueError(f"unknown algorithm {algorithm!r}; use one of {', '.join(ALGORITHMS)}")
    outer = hashlib.new(algorithm)
    for rel, path in iter_files(root, excludes):
        inner = hashlib.new(algorithm, path.read_bytes()).hexdigest()
        outer.update(rel.encode() + b"\0" + inner.encode() + b"\n")
    return outer.hexdigest()
