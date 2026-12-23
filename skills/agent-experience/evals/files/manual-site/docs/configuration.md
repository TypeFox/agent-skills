# Configuration

Put a `treehash.toml` file in the directory you hash to set defaults for
that tree:

```toml
algorithm = "blake2b"
exclude = ["*.log", "tmp/*"]
```

Options given on the command line take precedence over `algorithm`; globs
from `--exclude` are added to `exclude`.

!!! note
    The configuration file is itself a file in the tree. Exclude it if the
    hash should not change when the configuration does.
