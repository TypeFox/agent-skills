# Releasing fxrates

1. `make lint && make test`
2. Bump `version` in `pyproject.toml` and `__version__` in `fxrates/__init__.py`
   (they must match).
3. Move the entries under "Unreleased" in `CHANGELOG.md` to a new heading
   `## X.Y.Z — YYYY-MM-DD`.
4. Commit as `Release X.Y.Z` and tag `vX.Y.Z`.
5. `python3 -m build` and upload the wheel to the internal index with
   `twine upload -r internal dist/*`.
