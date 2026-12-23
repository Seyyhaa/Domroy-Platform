import json
import sys
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import geo  # noqa: E402
from fetch import sha256  # noqa: E402


@pytest.fixture(scope="module")
def city():
    return geo.osm_boundaries()[0]


def test_every_raw_file_has_provenance_and_matches_checksum():
    inv = json.loads((geo.RAW / "inventory.json").read_text())
    files = {p.name for p in geo.RAW.iterdir() if p.name != "inventory.json"}
    assert files == set(inv)
    for f, m in inv.items():
        assert all(m[k] for k in ("url", "licence", "version", "downloaded_at", "sha256")), f
        assert sha256(geo.RAW / f) == m["sha256"], f


def test_corrected_communes_line_up_with_khans():
    com, _, spread = geo.communes()
    _, khans = geo.osm_boundaries()
    assert spread < 1
    merged = com.dissolve("khan").geometry
    for name, g in khans.set_index("khan").geometry.items():
        assert merged[name].intersection(g).area / merged[name].union(g).area > 0.995, name


def test_official_points_are_in_the_city(city):
    for name, pts in geo.load_official().items():
        assert pts.within(city).all(), name


def test_population_is_clipped_and_counted_once(city):
    x, y, p = geo.population("total", city)
    assert (p > 0).all() and len({(round(a), round(b)) for a, b in zip(x, y)}) == len(p)
    assert abs(p.sum() / 2588245 - 1) < 0.05  # NIS projection for 2025


def test_nearest_distance_known_answer():
    from shapely.geometry import Point
    assert np.allclose(geo.nearest_m([(0, 0), (10, 0)], [Point(3, 4), Point(10, 1)]), [5, 1])


def test_clean_name():
    assert geo.clean_name(" ក\u200bខ   Clinic ") == "កខ Clinic"
    assert geo.clean_name(None) is None and geo.clean_name(float("nan")) is None
