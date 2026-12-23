# treehash

Reproducible content hashes for directory trees: the same files give the
same hash on every machine, whatever the file order, timestamps or
permissions. We use it to tell whether a build output really changed.

```sh
python3 -m treehash path/to/dir
```

The user manual is in `docs/` and is published as our documentation site
(MkDocs, see `mkdocs.yml`).

## Development

```sh
make test
make lint
make docs      # builds the site into site/
```
