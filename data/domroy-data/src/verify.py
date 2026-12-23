"""Independent check of final/top5.json. Shares no scoring or distance code with score.py.

It reads the raw population file again, measures distances with a plain buffer
test, and recounts how many people the sites reach one by one and together.
"""
import json
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
import shapely

ROOT = Path(__file__).resolve().parent.parent


def raster_points(name, city):
    with rasterio.open(ROOT / "raw" / name) as src:
        x0, y0, x1, y1 = city.to_crs(src.crs).total_bounds
        rows, cols = np.mgrid[src.index(x0, y1)[0]:src.index(x0, y0)[0] + 1, src.index(x0, y0)[1]:src.index(x1, y0)[1] + 1]
        rows, cols = rows.ravel(), cols.ravel()
        v = src.read(1)[rows, cols].astype(float)
        v[v == src.nodata] = 0
        lon = src.transform.c + (cols + 0.5) * src.transform.a
        lat = src.transform.f + (rows + 0.5) * src.transform.e
    p = gpd.GeoSeries(gpd.points_from_xy(lon, lat), crs=4326).to_crs(32648).values
    return p, v


def main():
    b = gpd.read_parquet(ROOT / "raw" / "overture_boundaries.parquet").to_crs(32648)
    city = gpd.GeoSeries([b[b.subtype == "region"].geometry.union_all()], crs=32648)
    p, total = raster_points("worldpop_total_2025.tif", city)
    kids = sum(k * raster_points(f"worldpop_age{a}_2025.tif", city)[1] for a, k in (("05", 1), ("10", 1), ("15", .6)))
    shapely.prepare(city.values)
    inside = p.within(city.iloc[0])
    p, weight = p[inside], {"health": total[inside], "education": kids[inside]}
    f = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    top = json.loads((ROOT / "final" / "top5.json").read_text())
    out, ok = {}, True
    for s, w in weight.items():
        tree = shapely.STRtree(f[(f.service == s) & f.counts_for_coverage].geometry.values)
        left = np.ones(len(p), bool)
        left[tree.query(np.asarray(p), predicate="dwithin", distance=1000)[0]] = False
        start, rows = left.copy(), []
        reached = np.zeros(len(p), bool)
        for r in top[s]["sites"]:
            c = gpd.GeoSeries(gpd.points_from_xy([r["lon"]], [r["lat"]]), crs=4326).to_crs(32648).iloc[0]
            hit = p.distance(c) <= 1000
            rows.append([r["rank"], r["newly_reached"], round(float(w[left & hit].sum()))])
            left &= ~hit
            if r["rank"] <= 5:
                reached |= hit
        both = round(float(w[start & reached].sum()))
        claimed = top[s]["sites"][4]["newly_reached_running_total"]
        # stored coordinates are rounded to 6 decimals (about 10 cm), so allow 0.1%
        good = all(abs(a - b) <= max(2, a * 0.001) for _, a, b in rows) and abs(both - claimed) <= claimed * 0.001
        ok &= good
        out[s] = {"rank_claimed_recounted": rows, "top5_claimed": claimed, "top5_together_recounted": both, "match": bool(good)}
    (ROOT / "reports" / "verify.json").write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
