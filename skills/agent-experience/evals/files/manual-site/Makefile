.PHONY: test lint docs

test:
	python3 -m unittest discover -s tests -t .

lint:
	ruff check .

docs:
	mkdocs build --strict
