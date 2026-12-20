"""Check data/clean against the Hex contract (docs/PARENT.md) and the acceptance tests
in docs/01_data.md. Exits with code 1 if any check fails.

    python data/scripts/validate.py            # check the committed files
    python data/scripts/validate.py --rebuild  # also rebuild from data/raw and compare bytes
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import geopandas as gpd
import h3
from shapely.geometry import Point, shape
from shapely.ops import unary_union

import config

HEX_CONTRACT = {
    "hex_id": str, "sangkat_id": str, "population": int,
    "nearest_clinic_km": float, "nearest_school_km": float,
    "clinic_count_1km": int, "school_count_1km": int,
    "road_score": float, "land_price_band": str,
    "gap_score_clinic": float, "gap_score_school": float,
}
FACILITY_COLUMNS = ["facility_id", "name", "type", "vertical", "lat", "lon", "source", "status", "sangkat_id"]
FACILITY_TYPES = set(config.VERTICAL)
OUTPUTS = ["hexes.json", "hexes.geojson", "facilities.csv", "places.csv", "place_types.json",
           "hex_place_counts.json", "sangkats.json", "sangkats.geojson",
           "build_report.json"]
MAX_BYTES = 10 * 1024 * 1024

failures: list[str] = []


def check(ok: bool, label: str, detail: str = "") -> None:
    print(f"[{'PASS' if ok else 'FAIL'}] {label}" + (f": {detail}" if detail and not ok else ""))
    if not ok:
        failures.append(label)


def is_type(value, expected) -> bool:
    if expected is float:
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected is int:
        return isinstance(value, int) and not isinstance(value, bool)
    return isinstance(value, expected)


def boundary(clean: Path):
    raw = config.RAW / "overture" / "division_area.parquet"
    if raw.exists():
        import build  # noqa: PLC0415  (reuse the exact boundary logic)
        return build.load_boundary().geometry.iloc[0], "Phnom Penh boundary from data/raw"
    feats = json.loads((clean / "sangkats.geojson").read_text())["features"]
    return unary_union([shape(f["geometry"]) for f in feats]).buffer(1e-4), "union of sangkats.geojson"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--clean", type=Path, default=config.CLEAN)
    ap.add_argument("--rebuild", action="store_true")
    args = ap.parse_args()
    clean: Path = args.clean

    for name in OUTPUTS:
        p = clean / name
        check(p.exists(), f"{name} exists")
        if p.exists():
            check(p.stat().st_size < MAX_BYTES, f"{name} under 10 MB", f"{p.stat().st_size} bytes")
    if failures:
        sys.exit(1)

    hex_doc = json.loads((clean / "hexes.json").read_text())
    meta, hexes = hex_doc.get("meta", {}), hex_doc.get("hexes", [])
    check(isinstance(meta.get("is_sample"), bool), "hexes.json meta.is_sample is set")
    check(bool(meta.get("data_updated")), "hexes.json meta.data_updated is set (timeliness)")
    check(len(hexes) > 0, "hexes.json has hexes")

    # Contract: exact field set and types.
    bad_fields = [h.get("hex_id") for h in hexes if set(h) != set(HEX_CONTRACT)]
    check(not bad_fields, "every hex has exactly the contract fields", f"{len(bad_fields)} hexes, e.g. {bad_fields[:3]}")
    bad_types = [(h.get("hex_id"), k) for h in hexes for k, t in HEX_CONTRACT.items()
                 if k in h and not is_type(h[k], t)]
    check(not bad_types, "every field has the contract type (no nulls)", str(bad_types[:5]))
    if bad_fields or bad_types:
        sys.exit(1)

    ids = [h["hex_id"] for h in hexes]
    check(len(ids) == len(set(ids)), "no duplicate hex_id")
    check(all(h3.is_valid_cell(i) and h3.get_resolution(i) == config.H3_RES for i in ids),
          f"every hex_id is a valid H3 cell at resolution {config.H3_RES}")
    check(all(h["population"] >= 0 for h in hexes), "population is never negative")
    check(all(h["land_price_band"] in {"low", "mid", "high"} for h in hexes), "land_price_band is low|mid|high")
    for k in ("road_score", "gap_score_clinic", "gap_score_school"):
        check(all(0.0 <= h[k] <= 1.0 for h in hexes), f"{k} between 0 and 1")
    for k in ("nearest_clinic_km", "nearest_school_km", "clinic_count_1km", "school_count_1km"):
        check(all(h[k] >= 0 for h in hexes), f"{k} is never negative")

    weights = json.loads(config.SCORING_CONFIG.read_text())["weights"]
    check(abs(sum(weights.values()) - 1.0) < 1e-9, "scoring weights sum to 1")

    # Inside Phnom Penh.
    geom, label = boundary(clean)
    outside_hex = [i for i in ids if not geom.contains(Point(h3.cell_to_latlng(i)[::-1]))]
    check(not outside_hex, f"every hex centre is inside Phnom Penh ({label})", str(outside_hex[:5]))

    with (clean / "facilities.csv").open(encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        check(reader.fieldnames == FACILITY_COLUMNS, "facilities.csv has the expected columns", str(reader.fieldnames))
        facs = list(reader)
    fids = [f["facility_id"] for f in facs]
    check(len(fids) == len(set(fids)), "no duplicate facility_id")
    check(all(f["type"] in FACILITY_TYPES for f in facs), "facility type is a known type")
    check(all(config.VERTICAL[f["type"]] == f["vertical"] for f in facs if f["type"] in FACILITY_TYPES),
          "facility vertical matches its type")
    coords_ok = all(-90 <= float(f["lat"]) <= 90 and -180 <= float(f["lon"]) <= 180 for f in facs)
    check(coords_ok, "facility coordinates are plausible numbers")
    outside_fac = [f["facility_id"] for f in facs if not geom.contains(Point(float(f["lon"]), float(f["lat"])))]
    check(not outside_fac, "every facility is inside Phnom Penh", str(outside_fac[:5]))

    with (clean / "places.csv").open(encoding="utf-8") as fh:
        places = list(csv.DictReader(fh))
    pids = [p["place_id"] for p in places]
    check(len(pids) == len(set(pids)), "no duplicate place_id")
    fid_set = set(fids)
    check(all(p["facility_id"] in fid_set for p in places if p["facility_id"]),
          "every places.csv facility_id exists in facilities.csv")
    outside_pl = [p["place_id"] for p in places if not geom.contains(Point(float(p["lon"]), float(p["lat"])))]
    check(not outside_pl, "every place is inside Phnom Penh", str(outside_pl[:5]))
    place_columns = set(places[0]) if places else set()
    check(all(p["type"] for p in places), "every place has a specific type")
    ptypes = json.loads((clean / "place_types.json").read_text())["types"]
    check(sum(t["count"] for t in ptypes) == len(places), "place_types.json counts add up to places.csv")
    hpc = json.loads((clean / "hex_place_counts.json").read_text())["hexes"]
    hex_ids = set(ids)
    check(all(h in hex_ids for h in hpc), "hex_place_counts.json uses only hexes from hexes.json")
    check(sum(sum(v.values()) for v in hpc.values()) <= len(places), "hex place counts never exceed places")

    sk = json.loads((clean / "sangkats.json").read_text())["sangkats"]
    skids = {s["sangkat_id"] for s in sk}
    check(len(skids) == len(sk), "no duplicate sangkat_id")
    check(all(h["sangkat_id"] in skids for h in hexes), "every hex sangkat_id exists in sangkats.json")
    check(all(f["sangkat_id"] in skids for f in facs), "every facility sangkat_id exists in sangkats.json")
    check(all(p["sangkat_id"] in skids for p in places), "every place sangkat_id exists in sangkats.json")

    # Data dictionary covers every column.
    dd = (config.REPO / "docs" / "data_dictionary.md").read_text(encoding="utf-8")
    documented = set(re.findall(r"`([a-z0-9_]+)`", dd))
    columns = set(HEX_CONTRACT) | set(FACILITY_COLUMNS) | set(sk[0]) | place_columns | {"lat", "lon"}
    missing = sorted(columns - documented)
    check(not missing, "docs/data_dictionary.md documents every column", str(missing))

    if args.rebuild:
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run([sys.executable, str(Path(__file__).with_name("build.py")), "--out", tmp],
                           check=True, stdout=subprocess.DEVNULL)
            diff = [n for n in OUTPUTS if digest(Path(tmp) / n) != digest(clean / n)]
        check(not diff, "rebuilding from data/raw reproduces the same files", str(diff))

    print(f"\n{len(failures)} check(s) failed" if failures else "\nAll checks passed")
    sys.exit(1 if failures else 0)


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else "missing"


if __name__ == "__main__":
    main()
