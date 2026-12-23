"""Phase 2: join population, facilities, Sangkats and land price to map cells.

    python src/cells.py    writes final/squares.parquet and final/cells.geojson

Distances are straight lines from each 100 m population square to the nearest
facility, 0 inside a mapped school or hospital ground. Facilities up to 3 km
outside the city are included so that edge areas are not made to look worse.
"""
import json
import sys

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
from shapely.geometry import Polygon

import geo
from clean import named_communes
from geo import CFG, ROOT, UTM

RADII = CFG["radii_m"]
BANDS = [(200, "low"), (750, "mid"), (float("inf"), "high")]  # 2011 tax value, USD per m2


def squares(city):
    """One row per populated 100 m square: all people and ages 5 to 17."""
    x, y, p = geo.population("total", city)
    d = pd.DataFrame({"x": x.round(2), "y": y.round(2), "people": p})
    # 15 to 17 is estimated as three fifths of the 15 to 19 group
    for age, share in (("age05", 1.0), ("age10", 1.0), ("age15", 0.6)):
        ax, ay, ap = geo.population(age, city)
        a = pd.DataFrame({"x": ax.round(2), "y": ay.round(2), age: ap * share})
        d = d.merge(a, on=["x", "y"], how="left")
    d["children_5_17"] = d[["age05", "age10", "age15"]].sum(axis=1)
    return d.drop(columns=["age05", "age10", "age15"])


def main():
    city, _ = geo.osm_boundaries()
    com = named_communes()
    fac = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    d = squares(city)
    pts = gpd.GeoDataFrame(geometry=gpd.points_from_xy(d.x, d.y), crs=UTM)
    ll = pts.to_crs(geo.LL).geometry
    d["cell"] = [h3.latlng_to_cell(a, b, CFG["h3_resolution"]) for a, b in zip(ll.y, ll.x)]
    for s in ("health", "education"):
        use = fac[(fac.service == s) & fac.counts_for_coverage]
        d[f"{s}_m"] = geo.nearest_m(d[["x", "y"]], use.geometry).round(1)
    j = gpd.sjoin_nearest(pts, com[["com_code", "sangkat", "khan", "geometry"]])
    j = j[~j.index.duplicated()]
    for c in ("com_code", "sangkat", "khan"):
        d[c] = j[c]
    d.to_parquet(ROOT / "final" / "squares.parquet", index=False)

    # cells: every H3 cell that overlaps the city
    shape = gpd.GeoSeries([city], crs=UTM).to_crs(geo.LL).iloc[0]
    ids = set(h3.geo_to_cells(shape, CFG["h3_resolution"])) | set(d.cell)
    c = gpd.GeoDataFrame({"cell": sorted(ids)}, geometry=[
        Polygon([(b, a) for a, b in h3.cell_to_boundary(i)]) for i in sorted(ids)], crs=geo.LL)
    c = c.set_index("cell")
    centre = gpd.GeoSeries(gpd.points_from_xy(*np.array([h3.cell_to_latlng(i)[::-1] for i in c.index]).T),
                           index=c.index, crs=geo.LL)
    cu = centre.to_crs(UTM)
    g = d.groupby("cell")
    c["people"], c["children_5_17"] = g.people.sum(), g.children_5_17.sum()
    c[["people", "children_5_17"]] = c[["people", "children_5_17"]].fillna(0)
    for s, who in (("health", "people"), ("education", "children_5_17")):
        use = fac[(fac.service == s) & fac.counts_for_coverage]
        c[f"{s}_nearest_m"] = geo.nearest_m(np.c_[cu.x, cu.y], use.geometry).round()
        for r in RADII:
            c[f"{s}_beyond_{r}m"] = d[who].where(d[f"{s}_m"] > r, 0).groupby(d.cell).sum()
        hits = gpd.sjoin(gpd.GeoDataFrame(geometry=cu.buffer(1000)), use[["geometry"]], predicate="intersects")
        c[f"{s}_within_1000m"] = hits.groupby(level=0).size()
    main_unit = d.groupby(["cell", "com_code"]).people.sum().reset_index().sort_values(
        ["cell", "people", "com_code"], ascending=[True, False, True]).drop_duplicates("cell").set_index("cell").com_code
    near = gpd.sjoin_nearest(gpd.GeoDataFrame(geometry=cu), com[["com_code", "geometry"]])
    near = near[~near.index.duplicated()].com_code
    c["com_code"] = main_unit.reindex(c.index).fillna(near)
    info = com.set_index("com_code")
    c["sangkat"], c["khan"] = c.com_code.map(info.sangkat), c.com_code.map(info.khan)
    land = gpd.read_file(geo.RAW / "odc_land_price_2011.geojson").to_crs(UTM)
    land = gpd.sjoin(land[["pri_sqm_us", "geometry"]], c[["geometry"]].to_crs(UTM), predicate="intersects")
    price = land.groupby("cell").pri_sqm_us.median()
    c["land_tax_value_2011"] = price
    c["land_band"] = [next(b for lim, b in BANDS if v < lim) if v == v else "no data" for v in c.land_tax_value_2011]
    num = [k for k in c.columns if "beyond" in k or "within" in k]
    c[num] = c[num].fillna(0)
    intish = num + ["people", "children_5_17"]
    c[intish] = c[intish].round().astype(int)
    c["centre_in_city"] = cu.within(city)
    c["lat"], c["lon"] = centre.y.round(6), centre.x.round(6)
    out = ROOT / "final" / "cells.geojson"
    out.unlink(missing_ok=True)
    c.reset_index().to_file(out, driver="GeoJSON", COORDINATE_PRECISION=6)

    res = {"cells": len(c), "people_in_squares": round(float(d.people.sum())),
           "people_in_cells": int(c.people.sum()), "children_5_17": round(float(d.children_5_17.sum())),
           "land_band": c.land_band.value_counts().to_dict()}
    for s, who in (("health", "people"), ("education", "children_5_17")):
        t = d[who].sum()
        res[s] = {f"beyond_{r}m": {"count": round(float(d.loc[d[f'{s}_m'] > r, who].sum())),
                                   "pct": round(100 * float(d.loc[d[f'{s}_m'] > r, who].sum() / t), 1)} for r in RADII}
    (ROOT / "reports" / "cells.json").write_text(json.dumps(res, indent=2) + "\n")
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    sys.exit(main())
