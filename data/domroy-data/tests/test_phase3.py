import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from score import combined, cover_matrix, exact, greedy  # noqa: E402


def small_map():
    """Three towns on a line. Sites A and B overlap on the middle town."""
    squares = np.array([[0, 0], [900, 0], [1800, 0], [9000, 0], [20000, 0]], float)
    people = np.array([100, 80, 90, 60, 500], float)
    sites = np.array([[450, 0], [1350, 0], [9000, 0]], float)
    far = np.array([1, 1, 1, 1, 0], float)      # the last town already has a clinic
    return cover_matrix(sites, squares, 1000), people, far


def test_greedy_counts_nobody_twice():
    c, w, u = small_map()
    picks = greedy(c, w, u, 3)
    assert picks == [(0, 180.0), (1, 90.0), (2, 60.0)]
    assert sum(p for _, p in picks) == combined(c, w, u, [0, 1, 2]) == 330


def test_exact_solver_on_known_answer():
    c, w, u = small_map()
    best = exact(c, w, u, 2)
    assert best["proved_best"] and round(best["people"]) == 270 and best["sites"] == [0, 1]


def test_results_are_consistent():
    top = json.loads((ROOT / "final" / "top5.json").read_text())
    rep = json.loads((ROOT / "reports" / "score.json").read_text())
    check = json.loads((ROOT / "reports" / "verify.json").read_text())
    for s, t in top.items():
        gains = [r["newly_reached"] for r in t["sites"]]
        assert len(gains) == 10 and gains == sorted(gains, reverse=True)
        assert all(r["newly_reached"] <= r["living_within_1km"] for r in t["sites"])
        assert all(r["nearest_now"]["distance_m"] > 0 for r in t["sites"])
        for r in t["sites"]:
            a = r["reached_on_its_own"]
            assert a["with_doubtful_places"] <= a["main"] <= a["osm_and_official_only"]
        assert rep[s]["top5_reach"] <= rep[s]["exact_best_reach"] + 1
        assert check[s]["match"]


def test_no_site_is_in_mapped_water():
    import geopandas as gpd
    w = gpd.read_parquet(ROOT / "raw" / "overture_water.parquet")
    w = w[w.geom_type.isin(["Polygon", "MultiPolygon"]) & w.is_valid]
    for t in json.loads((ROOT / "final" / "top5.json").read_text()).values():
        p = gpd.GeoSeries(gpd.points_from_xy([r["lon"] for r in t["sites"]], [r["lat"] for r in t["sites"]]), crs=4326)
        assert not any(w.contains(q).any() for q in p)
