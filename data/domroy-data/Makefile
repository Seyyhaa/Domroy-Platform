PY ?= python
all: clean cells sources gate1 score verify census sites areas business explain test
raw: ; $(PY) src/fetch.py
audit: ; $(PY) src/audit.py
clean: ; $(PY) src/clean.py
cells: ; $(PY) src/cells.py
sources: ; $(PY) src/sources.py
score: ; $(PY) src/score.py
census: ; $(PY) src/census_check.py
business: ; $(PY) src/business.py
explain: ; $(PY) src/explain.py
areas: ; $(PY) src/areas.py
verify: ; $(PY) src/verify.py
sites: ; $(PY) src/site_check.py
gate1: ; $(PY) src/gate1.py
test: ; $(PY) -m pytest -q
.PHONY: all raw audit clean cells sources gate1 score verify census sites areas business explain test
