"""Write data/clean/sangkats.geojson: the 96 Sangkats, with the position correction and
population used in the final data.

    python data/scripts/boundaries.py

Needs the raw downloads (`make raw` in data/domroy-data). Only run it when the boundaries change.
"""
import csv
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(DATA / "domroy-data" / "src"))

import geo  # noqa: E402
import pandas as pd  # noqa: E402
from clean import named_communes  # noqa: E402
from shapely import set_precision  # noqa: E402
from shapely.geometry import mapping  # noqa: E402


def main():
    with (DATA / "scripts" / "sangkat_names_km.csv").open(encoding="utf-8") as f:
        khmer = {r["sangkat_id"]: r["name_km"] for r in csv.DictReader(f)}
    com = named_communes().sort_values("com_code").reset_index(drop=True)
    people = pd.read_parquet(geo.ROOT / "final" / "squares.parquet").groupby("com_code").people.sum()
    label = com.representative_point().to_crs(geo.LL)
    shape = set_precision(com.simplify_coverage(10).to_crs(geo.LL).array, 1e-6)
    features = []
    for i, c in enumerate(com.itertuples()):
        sid = f"sk-{c.com_code}"
        features.append({"type": "Feature", "properties": {
            "sangkat_id": sid, "name": c.sangkat, "name_km": khmer[sid], "khan": c.khan,
            "area_km2": round(c.geometry.area / 1e6, 2), "population": round(people[c.com_code]),
            "label_lat": round(label[i].y, 6), "label_lon": round(label[i].x, 6)}, "geometry": mapping(shape[i])})
    (DATA / "clean" / "sangkats.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8")
    print(len(features), "Sangkats")


if __name__ == "__main__":
    main()
