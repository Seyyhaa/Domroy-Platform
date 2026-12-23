"""Competitors and room in the market for coffee shops, restaurants and pharmacies.

    python src/business.py    writes final/businesses.csv, final/business_areas.json, reports/business.json

For each map area and radius:
    residents_per_shop = people living within the radius / (competitors within the radius + 1)
The +1 is the user's own shop. room_score and demand_score say what share of areas (0 to 100) this area beats.
There are no weights, and neither score predicts sales. No language model is used.
room_steady is true when room_score moves 10 points or less after also counting lower-confidence records (LOW).
A type with "no_score" in the config gets counts and the nearest places, but no room_score.
"""
import json

import geopandas as gpd
import numpy as np
import pandas as pd
from rapidfuzz import fuzz
from scipy.spatial import cKDTree
from scipy.stats import rankdata, spearmanr

import geo
from geo import CFG, ROOT, UTM
from score import cover_matrix

RULES = {k: v for k, v in json.loads((ROOT / "config" / "business_types.json").read_text()).items() if k[0] != "_"}
STACK = 10             # a point shared by this many places is not a real location
MIN_PEOPLE = 1000      # below this many residents within the radius an area gets no score
LISTED = 8
LOW = 0.3              # the stricter count uses min_overture_confidence, this one adds doubtful records


def places(kind, v):
    r = RULES[kind]
    cat, name = v.category.fillna(""), v.name.fillna("")
    hit = cat.str.contains(r["category"]) | (name.str.contains(r["name"], case=False) & cat.str.contains(r["name_only_in"]))
    d = v[hit & ~name.str.contains(r["drop"], case=False) & (name != "")]
    d = d.sort_values(["confidence", "sid"], ascending=[False, True]).reset_index(drop=True)
    gone = set()
    for i, j in sorted(cKDTree(np.c_[d.geometry.x, d.geometry.y]).query_pairs(50)):
        a, b = d.name[i].lower(), d.name[j].lower()
        if i not in gone and fuzz.token_sort_ratio(a, b) >= 85:
            gone.add(j)          # keep the record with the higher confidence
    return d.drop(index=list(gone)).assign(business=kind)


def percentile(x, ok):
    out = np.full(len(x), np.nan)
    out[ok] = 100 * (rankdata(x[ok], method="average") - 0.5) / ok.sum()
    return out


def load():
    """(places counted, the same with lower-confidence records added, by type), in the city and 3 km around it."""
    city, _ = geo.osm_boundaries()
    v = geo.load_overture()
    v = v[v.within(city.buffer(CFG["context_buffer_m"]))].copy()
    v["stack"] = v.groupby([v.geometry.x.round(1), v.geometry.y.round(1)]).sid.transform("size")
    v = v[(v.confidence >= LOW) & (v["stack"] < STACK)]
    more = {k: places(k, v) for k in RULES}
    v = v[v.confidence >= CFG["min_overture_confidence"]]
    return pd.concat([places(k, v) for k in RULES], ignore_index=True), more


def main():
    city, _ = geo.osm_boundaries()
    b, more = load()
    b["in_city"] = b.within(city)
    ll = b.geometry.to_crs(geo.LL)
    b["lat"], b["lon"] = ll.y.round(6), ll.x.round(6)
    b[["sid", "business", "name", "category", "lat", "lon", "confidence", "in_city"]].rename(columns={"sid": "id"}).to_csv(
        ROOT / "final" / "businesses.csv", index=False)

    cells = gpd.read_file(ROOT / "final" / "cells.geojson").sort_values("cell").reset_index(drop=True)
    cells = cells[cells.centre_in_city].reset_index(drop=True)
    pt = gpd.GeoSeries(gpd.points_from_xy(cells.lon, cells.lat), crs=geo.LL).to_crs(UTM)
    cxy = np.c_[pt.x, pt.y]
    sq = pd.read_parquet(ROOT / "final" / "squares.parquet")
    people = {r: cover_matrix(cxy, sq[["x", "y"]].to_numpy(), r) @ sq.people.to_numpy() for r in CFG["radii_m"]}
    out = [{"cell": c.cell, "lat": c.lat, "lon": c.lon, "sangkat": c.sangkat, "khan": c.khan} for c in cells.itertuples()]
    report = {}
    for k in RULES:
        d = b[b.business == k].reset_index(drop=True)
        tree = cKDTree(np.c_[d.geometry.x, d.geometry.y])
        low = cKDTree(np.c_[more[k].geometry.x, more[k].geometry.y])
        show = "no_score" not in RULES[k]
        room, scored, steady = {}, {}, {}
        for r in CFG["radii_m"]:
            n = np.array([len(x) for x in tree.query_ball_point(cxy, r)])
            ok = people[r] >= MIN_PEOPLE
            per = people[r] / (n + 1)
            room[r], scored[r] = percentile(per, ok), ok
            demand = percentile(people[r], ok)
            n_low = np.array([len(x) for x in low.query_ball_point(cxy, r)])
            steady[r] = np.abs(percentile(people[r] / (n_low + 1), ok) - room[r]) <= 10
            for i, row in enumerate(out):
                row.setdefault(k, {"radius": {}})["radius"][str(r)] = {
                    "people_within": round(float(people[r][i])), "competitors": int(n[i]),
                    "residents_per_shop": round(float(per[i])) if ok[i] and show else None,
                    "room_score": round(float(room[r][i])) if ok[i] and show else None,
                    "room_steady": bool(steady[r][i]) if ok[i] and show else None,
                    "demand_score": round(float(demand[i])) if ok[i] else None}
        dist, near = tree.query(cxy, k=LISTED)
        for i, row in enumerate(out):
            row[k]["nearest"] = [{"id": d.sid[j], "name": d.name[j], "lat": d.lat[j], "lon": d.lon[j],
                                  "distance_m": round(float(m))} for m, j in zip(dist[i], near[i])]
        agree = {}
        for r in (500, 2000):
            both = scored[1000] & scored[r]
            a, c = room[1000][both], room[r][both]
            agree[f"1000m_vs_{r}m"] = {"areas": int(both.sum()), "rank_correlation": round(float(spearmanr(a, c)[0]), 2),
                                       "top20_shared": len(set(np.argsort(-a)[:20]) & set(np.argsort(-c)[:20]))}
        report[k] = {"places_in_city": int(d.in_city.sum()), "places_with_lower_confidence": int(more[k].within(city).sum()),
                     "score_shown": show, "areas_with_1000_people": int(scored[1000].sum()),
                     "steady_1000m": int(steady[1000][scored[1000]].sum()),
                     "no_competitor_but_5000_people": int(sum(
                         q[k]["radius"]["1000"]["competitors"] == 0 and q[k]["radius"]["1000"]["people_within"] >= 5000 for q in out)),
                     "agreement": agree}
    (ROOT / "final" / "business_areas.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    (ROOT / "reports" / "business.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
