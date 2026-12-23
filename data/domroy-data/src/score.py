"""Phase 3: rank new clinic and school sites by greedy maximum marginal coverage.

    python src/score.py    writes final/top5.json and reports/score.json

U is every 100 m square now farther than the radius from a counted facility.
Each pick takes the candidate that covers the most people left in U, then
removes the squares it covers. No weights, no language model.
"""
import json
import sys

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import coo_matrix, csr_matrix, eye, hstack
from scipy.spatial import cKDTree

import geo
from clean import gather
from geo import CFG, ROOT, UTM

R = CFG["main_radius_m"]
N_SITES, N_TOP = 10, 5
BUILT_M = 200          # a site needs a populated square this close, which rules out runways and empty land
SAME_SITE_M = 1000     # two sites this close count as the same recommendation
RUNS, DROP, SEED = 200, 0.10, 20261222
WHO = {"health": "people", "education": "children_5_17"}


def cover_matrix(cand_xy, sq_xy, r):
    """Sparse sites x squares matrix, 1 where the square is within r of the site."""
    pairs = cKDTree(cand_xy).query_ball_tree(cKDTree(sq_xy), r + 1e-9)
    rows = np.repeat(np.arange(len(pairs)), [len(p) for p in pairs])
    cols = np.fromiter((j for p in pairs for j in p), dtype=int, count=len(rows))
    return csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(cand_xy), len(sq_xy)))


def greedy(cover, weight, uncovered, n):
    """[(site, people newly reached)]. Ties go to the first site in cell order."""
    left = weight * uncovered
    picks = []
    for _ in range(n):
        gain = cover @ left
        s = int(np.argmax(np.round(gain, 6)))
        if gain[s] <= 0:
            break
        picks.append((s, float(gain[s])))
        left[cover[s].indices] = 0
    return picks


def combined(cover, weight, uncovered, sites):
    hit = np.asarray(cover[list(sites)].sum(axis=0)).ravel() > 0
    return float((weight * uncovered)[hit].sum())


def exact(cover, weight, uncovered, k):
    """Best possible k sites (maximal covering location problem, HiGHS solver)."""
    w = weight * uncovered
    a = cover[:, w > 0].tocsc()
    w = w[w > 0]
    groups = {}
    for j in range(a.shape[1]):          # squares reached by the same sites act as one
        key = tuple(sorted(a.indices[a.indptr[j]:a.indptr[j + 1]]))
        if key:
            groups[key] = groups.get(key, 0) + w[j]
    keys, w = list(groups), np.array(list(groups.values()))
    n, m = cover.shape[0], len(keys)
    col = np.array([i for key in keys for i in key])
    row = np.repeat(np.arange(m), [len(key) for key in keys])
    n_of = coo_matrix((-np.ones(len(col)), (row, col)), shape=(m, n))
    rows = [LinearConstraint(hstack([n_of, eye(m)]).tocsr(), -np.inf, 0),
            LinearConstraint(np.r_[np.ones(n), np.zeros(m)][None, :], k, k)]
    res = milp(-np.r_[np.zeros(n), w], constraints=rows, integrality=np.r_[np.ones(n), np.zeros(m)],
               bounds=Bounds(0, 1), options={"time_limit": 50, "mip_rel_gap": 1e-6})
    return {"people": float(-res.fun), "proved_best": bool(res.status == 0),
            "sites": [int(i) for i in np.nonzero(res.x[:n] > 0.5)[0]]}


def hrsl_squares(city):
    with rasterio.open(f"zip://{ROOT / 'raw' / 'hrsl_general.zip'}!hrsl_general.tif") as src:
        a = np.nan_to_num(src.read(1).astype(float))
        r, c = np.nonzero(a > 0)
        xs, ys = rasterio.transform.xy(src.transform, r, c)
    p = gpd.GeoSeries(gpd.points_from_xy(xs, ys), crs=geo.LL).to_crs(UTM)
    keep = p.within(city).to_numpy()
    return np.c_[p.x, p.y][keep], a[r, c][keep]


def main():
    city, _ = geo.osm_boundaries()
    sq = pd.read_parquet(ROOT / "final" / "squares.parquet")
    cells = gpd.read_file(ROOT / "final" / "cells.geojson").sort_values("cell").reset_index(drop=True)
    fac = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    names = pd.read_csv(ROOT / "final" / "facilities.csv").set_index("id")
    xy = sq[["x", "y"]].to_numpy()

    pt = gpd.GeoSeries(gpd.points_from_xy(cells.lon, cells.lat), crs=geo.LL).to_crs(UTM)
    cells["x"], cells["y"] = pt.x, pt.y
    built = cKDTree(xy).query(cells[["x", "y"]])[0] <= BUILT_M
    water = gpd.read_parquet(ROOT / "raw" / "overture_water.parquet").to_crs(UTM)
    water = water[water.geom_type.isin(["Polygon", "MultiPolygon"]) & water.is_valid]
    inside = gpd.sjoin(gpd.GeoDataFrame(geometry=pt), water[["geometry"]], predicate="within").index.unique()
    dry = ~cells.index.isin(inside)
    cand = cells[cells.centre_in_city & (cells.people > 0) & built & dry].reset_index(drop=True)
    cxy = cand[["x", "y"]].to_numpy()
    cover = {r: cover_matrix(cxy, xy, r) for r in CFG["radii_m"]}
    apart = np.hypot(*(cxy[:, None] - cxy[None]).transpose(2, 0, 1))
    hx, hp = hrsl_squares(city)
    hcover = cover_matrix(cxy, hx, R)

    top, report = {}, {"candidates": len(cand), "cells_in_city": int(cells.centre_in_city.sum())}
    for s, who in WHO.items():
        w = sq[who].to_numpy()
        g = fac[(fac.service == s) & fac.counts_for_coverage].reset_index(drop=True)
        dist = sq[f"{s}_m"].to_numpy()
        U = dist > R
        picks = greedy(cover[R], w, U, N_SITES)
        sites = [i for i, _ in picks]
        top5 = sites[:N_TOP]
        gain5 = sum(p for _, p in picks[:N_TOP])
        assert abs(gain5 - combined(cover[R], w, U, top5)) < 1e-3

        best = exact(cover[R], w, U, N_TOP)
        rng = np.random.default_rng(SEED)
        rand = np.array([combined(cover[R], w, U, rng.choice(len(cand), N_TOP, replace=False)) for _ in range(1000)])
        crowded = cand[who].nlargest(N_TOP).index

        # other settings: does a Top 5 site, or one within 1 km of it, come back?
        near = gather(s, city.buffer(CFG["context_buffer_m"]))
        every = fac[fac.service == s]
        strict = g[g.id.map(names.sources).str.contains("osm|official")]
        loose = pd.concat([every.geometry, near[near.kind == "unsure"].geometry])
        alt = {}
        for r in CFG["radii_m"]:
            if r != R:
                alt[f"radius_{r}m"] = greedy(cover[r], w, dist > r, N_TOP)
        alt["osm_and_official_only"] = greedy(cover[R], w, geo.nearest_m(xy, strict.geometry) > R, N_TOP)
        alt["with_doubtful_places"] = greedy(cover[R], w, geo.nearest_m(xy, loose) > R, N_TOP)
        alt["meta_population"] = greedy(hcover, hp, geo.nearest_m(hx, g.geometry) > R, N_TOP)

        # people each site would reach on its own under other data
        far_strict = geo.nearest_m(xy, strict.geometry) > R
        far_loose = geo.nearest_m(xy, loose) > R
        far_meta = geo.nearest_m(hx, g.geometry) > R
        share_kids = 1.0 if s == "health" else float(w.sum() / sq.people.sum())
        alone = {"main": cover[R] @ (w * U), "with_doubtful_places": cover[R] @ (w * far_loose),
                 "osm_and_official_only": cover[R] @ (w * far_strict), "meta_population": hcover @ (hp * far_meta) * share_kids}

        # A shorter facility list can only raise the number a site reaches, so the label rests on the
        # tests that can lower it: removing 10% of places, and counting every doubtful place as real.
        def back(i, chosen):
            return bool((apart[i, chosen] <= SAME_SITE_M).any())

        # drop 10% of facilities at random, 200 times
        reach = gpd.sjoin(gpd.GeoDataFrame(geometry=gpd.points_from_xy(*xy.T), crs=UTM),
                          gpd.GeoDataFrame(geometry=g.geometry.reset_index(drop=True)), predicate="dwithin", distance=R)
        m = csr_matrix((np.ones(len(reach)), (reach.index_right.to_numpy(), reach.index.to_numpy())), shape=(len(g), len(xy)))
        kept = {i: 0 for i in sites}
        for _ in range(RUNS):
            on = (rng.random(len(g)) >= DROP).astype(float)
            alt_sites = [i for i, _ in greedy(cover[R], w, (m.T @ on) == 0, N_TOP)]
            for i in sites:
                kept[i] += back(i, alt_sites)

        rows, total = [], 0.0
        centre = gpd.GeoDataFrame(geometry=gpd.points_from_xy(*cxy[sites].T), crs=UTM)
        for rank, ((i, gain), p) in enumerate(zip(picks, centre.geometry), 1):
            total += gain
            c = cand.loc[i]
            d = g.geometry.distance(p)
            j = int(d.idxmin())
            agree = {k: back(i, [a for a, _ in v]) for k, v in alt.items()}
            share = kept[i] / RUNS
            rows.append({
                "rank": rank, "role": "top5" if rank <= N_TOP else "reserve", "cell": c.cell,
                "lat": round(float(c.lat), 6), "lon": round(float(c.lon), 6), "sangkat": c.sangkat, "khan": c.khan,
                "newly_reached": round(gain), "newly_reached_running_total": round(total),
                "living_within_1km": round(float(w[cover[R][i].indices].sum())),
                "nearest_now": {"id": g.id[j], "name": None if pd.isna(names.name[g.id[j]]) else names.name[g.id[j]],
                                "type": names.type[g.id[j]], "distance_m": round(float(d[j]))},
                "facilities_within": {str(r): int((d <= r).sum()) for r in (1000, 2000, 3000)},
                "land_band_2011": c.land_band,
                "reached_on_its_own": {k: round(float(v[i])) for k, v in alone.items()},
                "stability": {"kept_when_10pct_removed": round(share, 3), "agrees": agree,
                              "label": "strong" if share >= 0.8 and agree["with_doubtful_places"] else "sensitive"}})
        top[s] = {"measure": "people newly within 1 km" if s == "health" else "children aged 5 to 17 newly within 1 km",
                  "radius_m": R, "sites": rows}
        far = float(w[U].sum())
        report[s] = {
            "beyond_1km_now": round(far), "top5_reach": round(gain5), "top5_share_of_gap_pct": round(100 * gain5 / far, 1),
            "exact_best_reach": round(best["people"]), "exact_proved": best["proved_best"],
            "greedy_vs_exact_pct": round(100 * gain5 / best["people"], 2),
            "exact_same_sites": sorted(best["sites"]) == sorted(top5),
            "exact_cells": [cand.cell[i] for i in best["sites"]],
            "random_mean": round(rand.mean()), "random_95th": round(float(np.quantile(rand, .95))), "random_max": round(rand.max()),
            "most_crowded_cells_reach": round(combined(cover[R], w, U, crowded)),
            "other_settings": {k: {"reach": round(sum(p for _, p in v)),
                                   "sites": [f"{cand.sangkat[i]} ({cand.cell[i]})" for i, _ in v],
                                   "top5_confirmed": sum(back(i, [a for a, _ in v]) for i in top5)} for k, v in alt.items()}}
    (ROOT / "final" / "top5.json").write_text(json.dumps(top, indent=2, ensure_ascii=False) + "\n")
    (ROOT / "reports" / "score.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    for s in WHO:
        print(s, json.dumps({k: v for k, v in report[s].items() if k not in ("exact_cells",)}, ensure_ascii=False))
        for r in top[s]["sites"]:
            print(r["rank"], r["sangkat"], "/", r["khan"], r["newly_reached"], r["living_within_1km"], r["nearest_now"]["distance_m"],
                  r["stability"]["kept_when_10pct_removed"], [k for k, v in r["stability"]["agrees"].items() if v], r["stability"]["label"], r["reached_on_its_own"])


if __name__ == "__main__":
    sys.exit(main())
