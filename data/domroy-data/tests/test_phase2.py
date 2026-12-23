import json
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import pytest
from shapely.geometry import Point

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import geo  # noqa: E402
from clean import classify, merge, similar  # noqa: E402


@pytest.fixture(scope="module")
def fac():
    return pd.read_csv(ROOT / "final" / "facilities.csv", dtype={"com_code": str})


@pytest.mark.parametrize("service,name,expected", [
    ("health", "Khema Clinic & Maternity", "clinic"),
    ("health", "មណ្ឌលសុខភាព គោករកា", "health centre"),
    ("health", "មន្ទីរពេទ្យកាល់ម៉ែត", "hospital"),
    ("health", "SMILE Maternity & Woman Clinic", "clinic"),
    ("health", "Angkor Dental Clinic", None),
    ("health", "Pharmacy La Rose", None),
    ("health", "D-Vet Animal Clinic", None),
    ("health", "Today.Fitness", "unsure"),
    ("education", "សាលាបឋមសិក្សា ឫស្សីកែវ", "school"),
    ("education", "Orange Crest Preschool", "kindergarten"),
    ("education", "Phnom Penh Center University", None),
    ("education", "Aii Language Center", None),
    ("education", "Royal School of Administration", None),
])
def test_type_rules(service, name, expected):
    assert classify(service, name)[0] == expected


def test_merge_joins_duplicates_but_not_neighbours():
    d = gpd.GeoDataFrame({
        "name": ["Khema Clinic", "KHEMA CLINIC", "Molly Clinic", "Khema Clinic"],
        "location": ["mapped", "listed", "listed", "listed"], "kind": ["clinic"] * 4},
        geometry=[Point(0, 0), Point(30, 0), Point(20, 0), Point(5000, 0)], crs=geo.UTM)
    g = merge(d)
    assert g[0] == g[1] and len(set(g)) == 3
    assert not similar("Khema Clinic", "Molly Clinic")


def test_facility_table(fac):
    assert fac.id.is_unique
    assert fac[["service", "type", "lat", "lon", "location", "sources"]].notna().all().all()
    assert set(fac.service) == {"health", "education"}
    c = fac[fac.in_city]
    assert c[["sangkat", "khan", "com_code"]].notna().all().all()
    assert c.khan.nunique() == 12 and not c.sangkat.str.contains(r"\*").any()
    assert not fac[fac.location == "placeholder"].counts_for_coverage.any()


def test_every_official_place_is_kept(fac):
    ids = ";".join(fac.source_ids)
    for name, pts in geo.load_official().items():
        for i in range(len(pts)):
            assert f"official:{name}#{i}" in ids


def test_cells_and_squares_agree_with_the_source():
    d = pd.read_parquet(ROOT / "final" / "squares.parquet")
    c = gpd.read_file(ROOT / "final" / "cells.geojson")
    _, _, p = geo.population("total", geo.osm_boundaries()[0])
    assert np.isclose(d.people.sum(), p.sum())
    assert abs(c.people.sum() / p.sum() - 1) < 0.01
    assert c.cell.is_unique and c.geometry.is_valid.all()
    assert (d.children_5_17 <= d.people + 1e-6).mean() > 0.999
    for s, who in (("health", "people"), ("education", "children_5_17")):
        assert abs(c[f"{s}_beyond_1000m"].sum() - d.loc[d[f"{s}_m"] > 1000, who].sum()) < len(c)
        assert (c[f"{s}_beyond_500m"] >= c[f"{s}_beyond_1000m"]).all()


def test_distances_by_brute_force():
    """20 squares checked against a plain distance loop over every facility."""
    d = pd.read_parquet(ROOT / "final" / "squares.parquet").sample(20, random_state=5)
    f = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    for s in ("health", "education"):
        g = f[(f.service == s) & f.counts_for_coverage].geometry
        for r in d.itertuples():
            assert abs(g.distance(Point(r.x, r.y)).min() - getattr(r, f"{s}_m")) < 0.2


def test_places_under_an_unrelated_category_are_found(fac):
    """A clinic listed as a grocery store was missed until the map check of 22 December."""
    assert fac.name.fillna("").str.contains("Norea ChongPrek").any()
    assert not fac.name.fillna("").str.contains("High School Tea|Baby Shop|សាលាសង្កាត់").any()
