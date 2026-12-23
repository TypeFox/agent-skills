import os
import tempfile
import time
import unittest
from pathlib import Path

from treehash import hash_tree


def make_tree(root, files):
    for rel, content in files.items():
        path = Path(root) / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


class HashTreeTest(unittest.TestCase):
    def test_same_content_same_hash(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            make_tree(a, {"x.txt": b"1", "sub/y.txt": b"2"})
            make_tree(b, {"sub/y.txt": b"2", "x.txt": b"1"})
            os.utime(Path(b) / "x.txt", (time.time() - 1000, time.time() - 1000))
            self.assertEqual(hash_tree(a), hash_tree(b))

    def test_content_change_changes_hash(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            make_tree(a, {"x.txt": b"1"})
            make_tree(b, {"x.txt": b"2"})
            self.assertNotEqual(hash_tree(a), hash_tree(b))

    def test_rename_changes_hash(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            make_tree(a, {"x.txt": b"1"})
            make_tree(b, {"z.txt": b"1"})
            self.assertNotEqual(hash_tree(a), hash_tree(b))

    def test_exclude(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            make_tree(a, {"x.txt": b"1", "build.log": b"noise"})
            make_tree(b, {"x.txt": b"1"})
            self.assertEqual(hash_tree(a, excludes=("*.log",)), hash_tree(b))

    def test_unknown_algorithm(self):
        with tempfile.TemporaryDirectory() as a:
            with self.assertRaises(ValueError):
                hash_tree(a, algorithm="md5")


if __name__ == "__main__":
    unittest.main()
