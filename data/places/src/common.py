"""Paths, settings and the helpers of the frozen release, which this layer reuses and never changes."""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FROZEN = ROOT.parent / "domroy-data"
RAW = ROOT / "raw"
FROZEN_RAW = Path(os.environ.get("DOMROY_RAW", FROZEN / "raw"))
sys.path.insert(0, str(FROZEN / "src"))

import geo  # noqa: E402  (needs the path above)

geo.RAW = FROZEN_RAW
CFG, UTM, LL = geo.CFG, geo.UTM, geo.LL
CONFIG = json.loads((ROOT / "config" / "place_types.json").read_text())
RULES = json.loads((ROOT / "config" / "cleaning.json").read_text())
TYPES = {t["id"]: t for t in CONFIG["types"]}
FROZEN_BUSINESS = ("coffee_shop", "restaurant", "pharmacy")
FACILITIES = {"clinic": "health_facility", "hospital": "health_facility", "doctor": "health_facility",
              "health centre": "health_facility", "school": "school", "kindergarten": "kindergarten"}


def write_json(path, value, **kw):
    path.write_text(json.dumps(value, ensure_ascii=False, **kw) + "\n")
