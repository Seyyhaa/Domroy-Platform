"""Paths and the helpers of the frozen release, which this layer reuses and never changes."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FROZEN = ROOT.parent / "domroy-data"
CLEAN = ROOT.parent / "clean"
RAW, FINAL, REPORTS = ROOT / "raw", ROOT / "final", ROOT / "reports"
SOURCES = json.loads((ROOT / "config" / "sources.json").read_text())
sys.path.insert(0, str(FROZEN / "src"))

import geo  # noqa: E402  (needs the path above)

CFG, UTM, LL = geo.CFG, geo.UTM, geo.LL


def write_json(path, value, **kw):
    path.write_text(json.dumps(value, ensure_ascii=False, **kw) + "\n")
