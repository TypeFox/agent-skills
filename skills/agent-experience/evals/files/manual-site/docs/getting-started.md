# Getting started

treehash needs Python 3.11 or newer and has no dependencies.

```sh
pip install treehash
```

Hash a directory:

```sh
python3 -m treehash dist/
```

It prints one hex digest. Run it again on a copy of the directory, on
another machine, and you get the same digest.

Fail a CI step when a tree changed:

```sh
python3 -m treehash dist/ --check 3f9a...e1
```

`--check` exits with status 1 if the digest differs. See
[Exit codes](reference/exit-codes.md).
