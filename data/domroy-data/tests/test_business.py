import json
from pathlib import Path

import geopandas as gpd
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent


def test_business_areas_match_a_recount():
    a = json.loads((ROOT / "final" / "business_areas.json").read_text())
    b = pd.read_csv(ROOT / "final" / "businesses.csv")
    assert b.duplicated(["id", "business"]).sum() == 0
    u = gpd.GeoSeries(gpd.points_from_xy(b.lon, b.lat), crs=4326).to_crs(32648)
    for x in a[::80]:
        p = gpd.GeoSeries(gpd.points_from_xy([x["lon"]], [x["lat"]]), crs=4326).to_crs(32648).iloc[0]
        d = u.distance(p)
        for k in ("coffee_shop", "restaurant", "pharmacy"):
            mine = d[b.business == k]
            r = x[k]["radius"]["1000"]
            assert (mine <= 999).sum() <= r["competitors"] <= (mine <= 1001).sum()
            assert abs(mine.min() - x[k]["nearest"][0]["distance_m"]) <= 1
            if k == "pharmacy":
                assert r["room_score"] is None and r["residents_per_shop"] is None
            elif r["people_within"] >= 1001:
                assert abs(r["residents_per_shop"] - r["people_within"] / (r["competitors"] + 1)) <= 1
                assert 0 <= r["room_score"] <= 100
            elif r["people_within"] < 999:
                assert r["room_score"] is None
