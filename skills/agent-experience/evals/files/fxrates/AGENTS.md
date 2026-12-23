# AGENTS.md

fxrates converts amounts between currencies at the ECB's daily euro reference
rates. Library first (`fxrates.convert`), with a small CLI (`python3 -m fxrates`).

## Commands

- `make test` — unit tests (stdlib unittest; no network, the ECB feed is a
  file under `tests/data/`)
- `make lint` — ruff
- One test module: `python3 -m unittest tests.test_convert`

## Layout

- `fxrates/source.py` — fetches and parses the ECB daily XML
- `fxrates/convert.py` — cross rates via EUR, rounding to the minor unit
- `fxrates/__main__.py` — CLI

## Rules

- Money is `Decimal`, never `float`. Round only once, at the end, half-even.
- Tests never touch the network: pass `fetch=` or patch
  `fxrates.source.fetch_xml`.

## Done means

`make lint` and `make test` pass.
