# Usage

```text
python3 -m treehash DIR [--algorithm NAME] [--exclude GLOB ...] [--check HASH]
```

`DIR`
:   The directory to hash. Only regular files count; empty directories do not
    change the hash.

`--algorithm NAME`
:   `sha256` (the default) or `blake2b`. The digest of each file and of the
    whole tree use the same algorithm.

`--exclude GLOB`
:   Leave out files whose path, relative to `DIR` and with forward slashes,
    matches the glob. Repeat the option for several globs. Globs from the
    configuration file are added to these.

`--check HASH`
:   Compare instead of print: exit 0 when the tree's digest is `HASH`, exit 1
    and print the actual digest to stderr when it is not.
