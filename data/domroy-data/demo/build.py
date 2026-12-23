"""Pack the final data into the files the demo page loads. Run after `make`.

    python demo/build.py    writes map.json, squares.json, places.json, reference.json and listings.json in demo/site

The page scores the exact spot a person taps, with the same formulas as src/areas.py and src/business.py: it adds up the
100 m squares, counts the places and compares the result with the 804 map areas in reference.json.
Coordinates are EPSG:32648 in tenths of a metre. Listings are invented examples.
"""
import json
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from shapely.geometry import box

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import business  # noqa: E402
import geo  # noqa: E402
from score import WHO, cover_matrix  # noqa: E402

SITE = ROOT / "demo" / "site"
PAGE_TYPE = {"health": "clinic", "education": "school"}


def rings(g, nd=5):
    parts = getattr(g, "geoms", [g])
    return [[[round(y, nd), round(x, nd)] for x, y in r.coords]
            for p in parts if p.geom_type == "Polygon" for r in (p.exterior, *p.interiors)]


def lines(g):
    return [[[round(y, 5), round(x, 5)] for x, y in p.coords] for p in getattr(g, "geoms", [g]) if p.geom_type == "LineString"]


def tenths(v):
    return np.round(np.asarray(v) * 10).astype(int).tolist()


def dump(name, data):
    (SITE / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def dump_rows(name, rows):
    (SITE / name).write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")


def main():
    city, khans = geo.osm_boundaries()
    frame = box(*city.buffer(4000).bounds)
    water = gpd.read_parquet(ROOT / "raw" / "overture_water.parquet").to_crs(geo.UTM)
    water = water[water.geom_type.isin(["Polygon", "MultiPolygon"])]
    water = water[water.area > 40000].intersection(frame).simplify(12)
    water = water[~water.is_empty].to_crs(geo.LL)
    roads = gpd.read_parquet(ROOT / "demo" / "roads.parquet").to_crs(geo.UTM)
    roads["big"] = roads["class"].isin(["motorway", "trunk", "primary"])
    roads["geometry"] = roads.intersection(frame).simplify(8)
    roads = roads[~roads.is_empty]
    merged = {b: gpd.GeoSeries([roads[roads.big == b].union_all()], crs=geo.UTM).line_merge().to_crs(geo.LL)[0] for b in (True, False)}
    k = khans.copy()
    mid = k.representative_point().to_crs(geo.LL)
    k["geometry"] = k.simplify(20)
    k = k.to_crs(geo.LL)
    sq = pd.read_parquet(ROOT / "final" / "squares.parquet")
    sq["com_code"] = sq.com_code.astype(int)
    com = geo.communes()[0].merge(sq[["com_code", "sangkat"]].drop_duplicates(), on="com_code")
    start = {}                       # where "jump to a Sangkat" lands: the populated square nearest its population centre
    for code, g in sq.groupby("com_code"):
        c = [np.average(g[a], weights=g.people) for a in ("x", "y")]
        near = g.loc[((g.x - c[0]) ** 2 + (g.y - c[1]) ** 2).idxmin()]
        start[code] = gpd.GeoSeries(gpd.points_from_xy([near.x], [near.y]), crs=geo.UTM).to_crs(geo.LL)[0]
    com["geometry"] = com.simplify(5)
    com = com.to_crs(geo.LL)

    cells = gpd.read_file(ROOT / "final" / "cells.geojson").sort_values("cell").reset_index(drop=True)
    cells = cells[cells.centre_in_city].reset_index(drop=True)
    pt = gpd.GeoSeries(gpd.points_from_xy(cells.lon, cells.lat), crs=geo.LL).to_crs(geo.UTM)
    cxy, sxy = np.c_[pt.x, pt.y], sq[["x", "y"]].to_numpy()
    cover = {r: cover_matrix(cxy, sxy, r) for r in geo.CFG["radii_m"]}
    people = {r: c @ sq.people.to_numpy() for r, c in cover.items()}
    dump("map.json", {
        "city": rings(gpd.GeoSeries([city.simplify(10)], crs=geo.UTM).to_crs(geo.LL)[0]),
        "water": [r for g in water for r in [rings(g)] if r],
        "big_roads": lines(merged[True]), "roads": lines(merged[False]),
        "khans": [{"name": n, "at": [round(p.y, 5), round(p.x, 5)], "rings": rings(g)} for n, p, g in zip(k.khan, mid, k.geometry)],
        "sangkats": [{"name": c.sangkat, "khan": c.khan, "at": [round(start[c.com_code].y, 5), round(start[c.com_code].x, 5)],
                      "rings": rings(c.geometry)} for c in com.itertuples()],
        "hexagons": [[round(float(p)), rings(g)] for p, g in zip(people[1000], cells.geometry)]})
    dump_rows("squares.json", [list(r) for r in zip(
        tenths(sq.x), tenths(sq.y), sq.people.round(3).tolist(), sq.children_5_17.round(3).tolist(),
        tenths(sq.health_m), tenths(sq.education_m))])

    # what the 804 areas score, so that a tapped spot can be placed among them
    ref, places = {}, {}
    b, more = business.load()
    for t in business.RULES:
        d = b[b.business == t]
        count = {n: {r: np.array([len(x) for x in cKDTree(np.c_[g.geometry.x, g.geometry.y]).query_ball_point(cxy, r)]) for r in cover}
                 for n, g in (("main", d), ("low", more[t]))}
        ref[t] = {}
        for r in cover:
            ok = people[r] >= business.MIN_PEOPLE
            ref[t][r] = {"demand": sorted(people[r][ok].round(3).tolist()),
                         **{n: sorted((people[r] / (c[r] + 1))[ok].round(3).tolist()) for n, c in count.items()}}
        places[t] = {"rows": [[n, x, y] for n, x, y in zip(d.name, tenths(d.geometry.x), tenths(d.geometry.y))],
                     "low": [list(p) for p in zip(tenths(more[t].geometry.x), tenths(more[t].geometry.y))]}
    shapes = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    info = pd.read_csv(ROOT / "final" / "facilities.csv").set_index("id")
    for s, t in PAGE_TYPE.items():
        far = sq[f"{s}_m"].to_numpy()
        ref[t] = {r: {"most": round(float((c @ (sq[WHO[s]].to_numpy() * (far > r))).max()), 3)} for r, c in cover.items()}
        rows = []
        for f in shapes[(shapes.service == s) & shapes.counts_for_coverage].itertuples():
            i, p = info.loc[f.id], f.geometry.representative_point()
            row = ["Unnamed " + i.type if pd.isna(i["name"]) else i["name"], *tenths([p.x, p.y])]
            if f.geometry.geom_type == "Polygon":
                row.append([tenths(xy) for xy in f.geometry.exterior.coords])
            rows.append(row)
        places[t] = {"rows": rows}
    dump("reference.json", {"min_people": business.MIN_PEOPLE, "types": ref})
    dump("places.json", places)

    listings, used = [], {}
    at = {c.sangkat: (c.khan, start[c.com_code]) for c in com.itertuples()}
    for n, x in enumerate(json.loads((ROOT / "demo" / "listings.json").read_text())["items"]):
        khan, p = at[x["in"]]
        i = used[x["in"]] = used.get(x["in"], -1) + 1
        listings.append({"id": n + 1, **{q: v for q, v in x.items() if q != "in"}, "sangkat": x["in"], "khan": khan,
                         "lat": round(p.y + (0.0012, -0.0014)[i % 2], 5), "lon": round(p.x + (-0.0011, 0.0013)[i % 2], 5)})
    dump("listings.json", listings)


if __name__ == "__main__":
    main()
