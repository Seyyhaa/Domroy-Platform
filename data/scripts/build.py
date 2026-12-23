"""Build the app files in data/clean/ from the frozen results in data/domroy-data/final/.

    python data/scripts/build.py [--out DIR]

Nothing is scored here. Every number is copied from the frozen files, so the app, the slides and the
demo show the same results. Only the Python standard library is needed.
"""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

DATA = Path(__file__).resolve().parents[1]
FINAL = DATA / "domroy-data" / "final"
CLEAN = DATA / "clean"
VERTICAL = {"health": "clinic", "education": "school"}  # name in the frozen files -> name in the app contract
MAIN_RADIUS = "1000"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def build_hexes():
    """One Hex object per map area, and its shape."""
    areas = {a["cell"]: a for a in read(FINAL / "areas.json")}
    records, features = [], []
    for f in sorted(read(FINAL / "cells.geojson")["features"], key=lambda f: f["properties"]["cell"]):
        p = f["properties"]
        if p["cell"] not in areas:  # the centre is outside the city
            continue
        a = areas[p["cell"]]
        rec = {"hex_id": p["cell"], "sangkat_id": f"sk-{p['com_code']}", "population": p["people"]}
        for service, v in VERTICAL.items():
            near = a[service]["radius"][MAIN_RADIUS]
            rec[f"nearest_{v}_km"] = a[service]["nearest"][0]["distance_m"] / 1000
            rec[f"{v}_count_1km"] = near["competitors"]
            rec[f"newly_reached_{v}"] = near["newly_reached"]
            rec[f"gap_score_{v}"] = near["score"]
        rec["land_price_band"] = p["land_band"]
        records.append(rec)
        features.append({"type": "Feature", "properties": {**rec, "lat": p["lat"], "lon": p["lon"]},
                         "geometry": f["geometry"]})
    return records, features


def build_facilities():
    with (FINAL / "facilities.csv").open(encoding="utf-8") as f:
        return [{"facility_id": r["id"], "name": r["name"], "type": r["type"], "vertical": VERTICAL[r["service"]],
                 "lat": r["lat"], "lon": r["lon"], "source": r["sources"], "location": r["location"],
                 "counts_for_coverage": r["counts_for_coverage"].lower(), "sangkat_id": f"sk-{r['com_code']}"}
                for r in csv.DictReader(f) if r["in_city"] == "True"]


def build_top5():
    """The Top 5 sites. They are chosen together, so they are not the five highest gap scores."""
    texts = read(FINAL / "explanations.json")
    text = {(s["service"], s["rank"]): s for s in texts["sites"]}
    out = {}
    for service, v in VERTICAL.items():
        out[v] = []
        for s in read(FINAL / "top5.json")[service]["sites"]:
            if s["role"] != "top5":
                continue
            t = text[service, s["rank"]]
            out[v].append({
                "rank": s["rank"], "hex_id": s["cell"], "lat": s["lat"], "lon": s["lon"], "sangkat": s["sangkat"],
                "khan": s["khan"], "newly_reached": s["newly_reached"],
                "newly_reached_running_total": s["newly_reached_running_total"], "nearest_now": s["nearest_now"],
                "status": t["status"], "explanation_en": [x["text"] for x in t["en"]],
                "explanation_km": [x["text"] for x in t["km"]]})
    return texts["khmer_approved_by"], out


def build_sangkats(hexes, facilities):
    hex_count = Counter(h["sangkat_id"] for h in hexes)
    places = Counter((f["sangkat_id"], f["vertical"]) for f in facilities if f["counts_for_coverage"] == "true")
    out = []
    for f in read(CLEAN / "sangkats.geojson")["features"]:
        sid = f["properties"]["sangkat_id"]
        out.append({**f["properties"], "hex_count": hex_count[sid],
                    "clinic_count": places[sid, "clinic"], "school_count": places[sid, "school"]})
    return out


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=CLEAN)
    out = ap.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    run, sources = read(FINAL / "run_info.json"), read(FINAL / "sources.json")
    meta = {
        "is_sample": False, "data_updated": max(s["downloaded_at"] for s in sources)[:10], "frozen_at": run["frozen_at"],
        "hex_system": f"H3 resolution {run['settings']['h3_resolution']}",
        "scoring": "gap_score = 100 x people newly within 1 km of a site in this hex / the most any hex reaches. "
                   "Clinics count all residents, schools count children aged 5 to 17. No weights.",
        "notes": {"land_price_band": "2011 land tax value, not a market price. 'no data' where the source has none.",
                  "distance": "straight line, not travel time"},
        "sources": [{k: s[k] for k in ("name", "licence", "version", "url")} for s in sources]}
    hexes, shapes = build_hexes()
    facilities = build_facilities()
    khmer_approved_by, top5 = build_top5()
    write_json(out / "hexes.json", {"meta": meta, "hexes": hexes})
    write_json(out / "hexes.geojson", {"type": "FeatureCollection", "features": shapes})
    write_json(out / "top5.json", {"meta": {"frozen_at": run["frozen_at"], "khmer_approved_by": khmer_approved_by}, **top5})
    write_json(out / "sangkats.json", {"meta": {k: meta[k] for k in ("is_sample", "data_updated", "frozen_at")},
                                       "sangkats": build_sangkats(hexes, facilities)})
    with (out / "facilities.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, facilities[0], lineterminator="\n")
        w.writeheader()
        w.writerows(facilities)
    print(len(hexes), "hexes,", len(facilities), "facilities")


if __name__ == "__main__":
    main()
