PY ?= python
all: build market test
raw: ; $(PY) src/download.py
build: ; $(PY) src/build.py
market: ; $(PY) src/market.py
test: ; $(PY) -m pytest -q tests
.PHONY: all raw build market test
