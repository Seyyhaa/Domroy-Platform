"""What would change if the official places of this layer also counted in the frozen gap score.

    python src/effect.py    writes reports/score_effect.json

Nothing in the frozen release changes. This only measures a choice that belongs to the team. It repeats the frozen
method (src/score.py) and stops if it does not first find the frozen Top 5 again. It needs `make raw` in data/domroy-data.
"""
import json

import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

from common import FINAL, FROZEN, LL, REPORTS, UTM, geo, write_json
from score import BUILT_M, N_TOP, R, SAME_SITE_M, WHO, cover_matrix, greedy

LAYER = {"health": "insured_health", "education": "public_schools"}


def main():
    sq = pd.read_parquet(FROZEN / "final" / "squares.parquet")
    xy = sq[["x", "y"]].to_numpy()
    cells = gpd.read_file(FROZEN / "final" / "cells.geojson").sort_values("cell").reset_index(drop=True)
    pt = gpd.GeoSeries(gpd.points_from_xy(cells.lon, cells.lat), crs=LL).to_crs(UTM)
    water = gpd.read_parquet(FROZEN / "raw" / "overture_water.parquet").to_crs(UTM)
    water = water[water.geom_type.isin(["Polygon", "MultiPolygon"]) & water.is_valid]
    wet = gpd.sjoin(gpd.GeoDataFrame(geometry=pt), water[["geometry"]], predicate="within").index.unique()
    near_people = cKDTree(xy).query(np.c_[pt.x, pt.y])[0] <= BUILT_M
    ok = cells.centre_in_city & (cells.people > 0) & near_people & ~cells.index.isin(wet)
    cand, cxy = cells[ok].reset_index(drop=True), np.c_[pt.x, pt.y][ok]
    cover = cover_matrix(cxy, xy, R)
    frozen = json.loads((FROZEN / "final" / "top5.json").read_text())
    out = {}
    for service, who in WHO.items():
        weight, dist = sq[who].to_numpy(), sq[f"{service}_m"].to_numpy()
        before = greedy(cover, weight, dist > R, N_TOP)
        if [cand.cell[i] for i, _ in before] != [s["cell"] for s in frozen[service]["sites"][:N_TOP]]:
            raise SystemExit(f"{service}: the frozen Top 5 was not found again")
        d = gpd.read_file(FINAL / f"{LAYER[service]}.geojson").to_crs(UTM)
        if "approximate" in d:
            d = d[~d.approximate]
        new = np.minimum(dist, geo.nearest_m(xy, d.geometry))
        after = greedy(cover, weight, new > R, N_TOP)
        alone_before, alone_after = cover @ (weight * (dist > R)), cover @ (weight * (new > R))
        shapes = gpd.read_parquet(FROZEN / "final" / "facility_shapes.parquet")
        known = shapes[(shapes.service == service) & shapes.counts_for_coverage].geometry
        gap = d.geometry.apply(lambda p: known.distance(p).min())

        def name(i):
            return f"{cand.sangkat[i]}, {cand.khan[i]}"

        apart = [min(np.hypot(*(cxy[i] - cxy[j])) for j, _ in after) for i, _ in before]
        out[service] = {
            "added_places": len(d), "farther_than_500m_from_a_counted_place": int((gap > 500).sum()),
            "farther_than_1km_from_a_counted_place": sorted(d.name[gap > R]),
            "beyond_1km_before": round(float(weight[dist > R].sum())), "beyond_1km_after": round(float(weight[new > R].sum())),
            "beyond_1km_before_pct": round(100 * float(weight[dist > R].sum() / weight.sum()), 1),
            "beyond_1km_after_pct": round(100 * float(weight[new > R].sum() / weight.sum()), 1),
            "top5_before": [{"site": name(i), "cell": cand.cell[i], "newly_reached": round(g), "alone_before": round(float(alone_before[i])),
                             "alone_after": round(float(alone_after[i])), "still_in_top5": bool(m <= SAME_SITE_M)}
                            for (i, g), m in zip(before, apart)],
            "top5_after": [{"site": name(i), "cell": cand.cell[i], "newly_reached": round(g)} for i, g in after]}
        if service == "education":
            older = d[d["type"] != "preschool"]
            far = np.minimum(dist, geo.nearest_m(xy, older.geometry)) > R
            out[service]["without_preschools"] = {
                "added_places": len(older), "beyond_1km_after": round(float(weight[far].sum())),
                "top5_after": [{"site": name(i), "cell": cand.cell[i], "newly_reached": round(g)} for i, g in greedy(cover, weight, far, N_TOP)]}
    write_json(REPORTS / "score_effect.json", out, indent=2)
    print(json.dumps(out, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
