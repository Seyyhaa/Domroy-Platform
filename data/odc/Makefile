PY ?= python
all: build effect test
raw: ; $(PY) src/download.py
build: ; $(PY) src/build.py
effect: ; $(PY) src/effect.py
test: ; $(PY) -m pytest -q tests
.PHONY: all raw build effect test
