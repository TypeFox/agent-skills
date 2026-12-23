"""Read .treehash.toml from the hashed directory, if present."""

import tomllib
from pathlib import Path

DEFAULTS = {"algorithm": "sha256", "exclude": []}


def load(root):
    cfg = dict(DEFAULTS)
    path = Path(root) / ".treehash.toml"
    if path.is_file():
        data = tomllib.loads(path.read_text())
        cfg.update({k: v for k, v in data.items() if k in DEFAULTS})
    return cfg
