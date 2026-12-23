.PHONY: test lint check-layers check

test:
	python3 -m unittest discover -s tests -t .

lint:
	ruff check .

check-layers:
	python3 scripts/check_layers.py

check: lint check-layers test
