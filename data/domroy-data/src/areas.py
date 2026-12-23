"""Score and competitor list for every map area, so the app can answer a tap at once.

    python src/areas.py    writes final/areas.json

score = 100 x people newly reached from this area / the most any area reaches, for the same radius.
It is a fixed calculation. No language model is used.
"""
import json

import geopandas as gpd
import numpy as np
import pandas as pd

import geo
from geo import CFG, ROOT, UTM
from score import WHO, cover_matrix

LISTED = 5  # nearest competitors to name


def main():
    cells = gpd.read_file(ROOT / "final" / "cells.geojson").sort_values("cell").reset_index(drop=True)
    cells = cells[cells.centre_in_city].reset_index(drop=True)
    sq = pd.read_parquet(ROOT / "final" / "squares.parquet")
    shapes = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    info = pd.read_csv(ROOT / "final" / "facilities.csv").set_index("id")
    pt = gpd.GeoSeries(gpd.points_from_xy(cells.lon, cells.lat), crs=geo.LL).to_crs(UTM)
    cxy, sxy = np.c_[pt.x, pt.y], sq[["x", "y"]].to_numpy()
    out = [{"cell": c.cell, "lat": c.lat, "lon": c.lon, "sangkat": c.sangkat, "khan": c.khan,
            "land_band_2011": c.land_band} for c in cells.itertuples()]
    for s, who in WHO.items():
        g = shapes[(shapes.service == s) & shapes.counts_for_coverage].reset_index(drop=True)
        w, dist = sq[who].to_numpy(), sq[f"{s}_m"].to_numpy()
        gaps = np.array([g.geometry.distance(p).to_numpy() for p in pt])
        by_radius = {}
        for r in CFG["radii_m"]:
            cover = cover_matrix(cxy, sxy, r)
            by_radius[r] = (cover @ w, cover @ (w * (dist > r)), (gaps <= r).sum(axis=1))
        for i, row in enumerate(out):
            near = [j for j in np.argsort(gaps[i], kind="stable")[:LISTED]]
            row[s] = {
                "radius": {str(r): {"score": round(100 * float(new[i] / new.max())), "people_within": round(float(all_[i])),
                                    "newly_reached": round(float(new[i])), "competitors": int(n[i])}
                           for r, (all_, new, n) in by_radius.items()},
                "nearest": [{"id": g.id[j], "name": None if pd.isna(info.name[g.id[j]]) else info.name[g.id[j]],
                             "type": info.type[g.id[j]], "lat": info.lat[g.id[j]], "lon": info.lon[g.id[j]],
                             "distance_m": round(float(gaps[i, j]))} for j in near]}
    (ROOT / "final" / "areas.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(len(out), "areas")


if __name__ == "__main__":
    main()
