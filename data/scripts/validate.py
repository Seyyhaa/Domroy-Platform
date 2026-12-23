"""Check data/clean/ against the contract in docs/PARENT.md and against the frozen results.

    pip install -r data/domroy-data/requirements.txt
    python data/scripts/validate.py

Exits with code 1 if a check fails.
"""
import csv
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import h3
from shapely.geometry import Point, shape

DATA = Path(__file__).resolve().parents[1]
CLEAN, FROZEN = DATA / "clean", DATA / "domroy-data"
HEX = {"hex_id": str, "sangkat_id": str, "population": int,
       "nearest_clinic_km": float, "clinic_count_1km": int, "newly_reached_clinic": int, "gap_score_clinic": int,
       "nearest_school_km": float, "school_count_1km": int, "newly_reached_school": int, "gap_score_school": int,
       "land_price_band": str}
BUILT = ["hexes.json", "hexes.geojson", "facilities.csv", "sangkats.json", "top5.json"]
TYPES = {"clinic": {"clinic", "hospital", "doctor", "health centre"}, "school": {"school", "kindergarten"}}
failures = []


def check(ok, label, detail=""):
    print(f"[{'PASS' if ok else 'FAIL'}] {label}" + (f": {detail}" if not ok else ""))
    if not ok:
        failures.append(label)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    frozen = read(FROZEN / "final" / "run_info.json")["sha256"]
    changed = [n for n, h in frozen.items() if n.startswith("final/") and digest(FROZEN / n) != h]
    check(not changed, "the frozen results are unchanged", changed)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, str(DATA / "scripts" / "build.py"), "--out", tmp], check=True, stdout=subprocess.DEVNULL)
        differ = [n for n in BUILT if digest(Path(tmp) / n) != digest(CLEAN / n)]
    check(not differ, "rebuilding gives the same files", differ)
    check(all(p.stat().st_size < 10 * 1024 * 1024 for p in CLEAN.iterdir()), "every file is under 10 MB")

    hexes = read(CLEAN / "hexes.json")["hexes"]
    by_id = {h["hex_id"]: h for h in hexes}
    check(len(hexes) == 804 and len(by_id) == 804, "804 hexes, no duplicates", len(hexes))
    check(all(set(h) == set(HEX) and all(type(h[k]) is t for k, t in HEX.items()) for h in hexes),
          "every hex has exactly the contract fields and types")
    check(all(h3.is_valid_cell(i) and h3.get_resolution(i) == 8 for i in by_id), "every hex_id is an H3 cell at resolution 8")
    check({h["land_price_band"] for h in hexes} <= {"low", "mid", "high", "no data"}, "land_price_band has known values")
    for v in TYPES:
        check(all(0 <= h[f"gap_score_{v}"] <= 100 for h in hexes), f"gap_score_{v} is between 0 and 100")
        best = max(h[f"newly_reached_{v}"] for h in hexes)
        check(all(abs(h[f"gap_score_{v}"] - 100 * h[f"newly_reached_{v}"] / best) <= 0.51 for h in hexes),
              f"gap_score_{v} follows from newly_reached_{v}")

    units = read(CLEAN / "sangkats.geojson")["features"]
    area = {f["properties"]["sangkat_id"]: shape(f["geometry"]) for f in units}
    check(len(area) == 96 and all(g.is_valid for g in area.values()), "96 Sangkats with valid shapes")
    check({s["sangkat_id"] for s in read(CLEAN / "sangkats.json")["sangkats"]} == set(area), "sangkats.json lists the same 96")
    check({h["sangkat_id"] for h in hexes} <= set(area), "every hex Sangkat exists")

    with (CLEAN / "facilities.csv").open(encoding="utf-8") as f:
        places = list(csv.DictReader(f))
    check(len({p["facility_id"] for p in places}) == len(places), "no duplicate facility_id")
    check(all(p["type"] in TYPES[p["vertical"]] for p in places), "every facility type belongs to its vertical")
    wrong = []
    for p in places:  # a few places at the city edge lie just outside every Sangkat and get the nearest one
        point = Point(float(p["lon"]), float(p["lat"]))
        gap = area[p["sangkat_id"]].distance(point)
        if gap > 0.002 or gap > min(g.distance(point) for g in area.values()) + 0.0002:  # shapes are simplified by up to 10 m
            wrong.append(p["facility_id"])
    check(not wrong, "every facility is in its Sangkat, or in the nearest one at the city edge", wrong[:5])

    top, final = read(CLEAN / "top5.json"), read(FROZEN / "final" / "top5.json")
    for service, v in (("health", "clinic"), ("education", "school")):
        want = [(s["cell"], s["newly_reached"]) for s in final[service]["sites"][:5]]
        check([(s["hex_id"], s["newly_reached"]) for s in top[v]] == want, f"the {v} Top 5 is the frozen Top 5")
        # the first site is chosen before any overlap, so it must equal its hex
        check(by_id[want[0][0]][f"newly_reached_{v}"] == want[0][1], f"the first {v} site agrees with its hex")

    documented = set(re.findall(r"`([a-z0-9_]+)`", (DATA.parent / "docs" / "data_dictionary.md").read_text(encoding="utf-8")))
    columns = {*HEX, *places[0], *units[0]["properties"], *top["clinic"][0], "hex_count", "clinic_count", "school_count"}
    check(columns <= documented, "docs/data_dictionary.md covers every column", sorted(columns - documented))
    print(f"\n{len(failures)} check(s) failed" if failures else "\nAll checks passed")
    sys.exit(bool(failures))


if __name__ == "__main__":
    main()
