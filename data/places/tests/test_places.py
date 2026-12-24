"""Checks on the published files. They need no raw downloads."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from common import CONFIG, FACILITIES, FROZEN, FROZEN_BUSINESS, ROOT, TYPES  # noqa: E402

P = pd.read_csv(ROOT / "final" / "places.csv")
AREAS = json.loads((ROOT / "final" / "place_areas.json").read_text())
LISTED = {t["id"]: t for t in json.loads((ROOT / "final" / "place_types.json").read_text())["place_types"]}
LICENCES = {"ODbL-1.0", "CDLA-Permissive-2.0", "Apache-2.0", "CC0-1.0", "CC-BY", "CC-BY-SA-4.0", "CC-BY-3.0-IGO"}


def test_every_place_has_id_type_position_source_and_licence():
    need = ["id", "type", "lat", "lon", "hex_id", "sources", "licences", "source_ids", "rule"]
    assert P[need].notna().all().all()
    assert P.id.is_unique
    assert set(P["type"]) == set(TYPES) == set(LISTED)
    assert {x for s in P.licences for x in s.split(";")} <= LICENCES
    assert P.lat.between(11.2, 11.95).all() and P.lon.between(104.5, 105.2).all()
    assert P[P.in_city].sangkat_id.isna().sum() < 50     # city land more than 300 m from any published Sangkat


def test_no_source_record_is_used_twice():
    ids = P[~P.frozen].source_ids.str.split(";").explode()
    assert ids.is_unique
    assert not set(ids) & set(P[P.frozen].source_ids.str.split(";").explode()) - {""}


def test_openstreetmap_rows_carry_its_licence():
    osm = P.source_ids.str.contains("osm:")
    assert P[osm].licences.str.contains("ODbL-1.0").all()


@pytest.mark.parametrize("kind", FROZEN_BUSINESS)
def test_frozen_businesses_are_all_there(kind):
    b = pd.read_csv(FROZEN / "final" / "businesses.csv")
    b = b[b.business == kind]
    mine = P[P.frozen & (P["type"] == kind)]
    assert len(mine) == len(b)
    assert set(b.id) <= set(mine.source_ids.str.split(";").explode())


def test_frozen_facilities_are_all_there():
    f = pd.read_csv(FROZEN / "final" / "facilities.csv")
    want = f[f.counts_for_coverage].type.map(FACILITIES).value_counts().to_dict()
    assert P[P["type"].isin(set(FACILITIES.values()))]["type"].value_counts().to_dict() == want


def test_type_list_matches_the_places():
    n = P[P.in_city]["type"].value_counts()
    assert all(t["places"] == n[k] for k, t in LISTED.items())
    assert {t["group"] for t in LISTED.values()} == {g["id"] for g in CONFIG["groups"]}
    assert all(t["has_score"] or t.get("note") for t in LISTED.values())
    assert not LISTED["pharmacy"]["has_score"]


def test_counts_and_scores_against_a_separate_calculation():
    """Degrees turned into metres here, a map projection in market.py. A place right at the edge may differ."""
    cells = pd.DataFrame(json.loads((FROZEN / "final" / "business_areas.json").read_text()))
    assert AREAS["cells"] == cells.cell.tolist()
    lat0 = np.radians(11.55)            # metres per degree on the WGS84 ellipsoid, at the city's latitude
    m_lat = 111132.95 - 559.85 * np.cos(2 * lat0) + 1.18 * np.cos(4 * lat0)
    a, o = cells.lat.to_numpy()[:, None], cells.lon.to_numpy()[:, None]
    m_lon = 111412.88 * np.cos(np.radians(a)) - 93.5 * np.cos(3 * np.radians(a))
    for kind, by_radius in AREAS["types"].items():
        p = P[P["type"] == kind]
        d = np.hypot((p.lat.to_numpy() - a) * m_lat, (p.lon.to_numpy() - o) * m_lon)
        for r, row in by_radius.items():
            n = np.array(row["competitors"])
            slack = 0.001 * int(r)          # the two ways to measure differ by less than 0.1%
            assert ((d <= int(r) - slack).sum(1) <= n).all() and (n <= (d <= int(r) + slack).sum(1)).all()
            if LISTED[kind]["has_score"]:
                people = np.array(AREAS["people_within"][r])
                ok = np.array([s is not None for s in row["room_score"]])
                per = people / (n + 1)
                assert np.abs(per[ok] - np.array(row["residents_per_shop"], float)[ok]).max() <= 1
                share = np.array([(per[ok] < x).sum() + ((per[ok] == x).sum() - 1) / 2 for x in per[ok]]) / ok.sum() * 100
                assert np.abs(share - np.array(row["room_score"], float)[ok]).max() <= 1.5
            else:
                assert set(row) == {"competitors"}


def test_people_match_the_frozen_release():
    cells = json.loads((FROZEN / "final" / "business_areas.json").read_text())
    for r, people in AREAS["people_within"].items():
        assert people == [c["coffee_shop"]["radius"][r]["people_within"] for c in cells]
        assert AREAS["demand_score"][r] == [c["coffee_shop"]["radius"][r]["demand_score"] for c in cells]
