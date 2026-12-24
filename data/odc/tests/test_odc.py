"""Checks on the published files. They need no raw downloads."""
import json
from pathlib import Path

import h3
import pytest

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT.parent
INFO = json.loads((ROOT / "final" / "layers.json").read_text())
LAYERS = {x["id"]: json.loads((ROOT / "final" / f"{x['id']}.geojson").read_text())["features"] for x in INFO["layers"]}
AREAS = json.loads((ROOT / "final" / "areas.json").read_text())
HEXES = {f["properties"]["hex_id"] for f in json.loads((DATA / "clean" / "hexes.geojson").read_text())["features"]}
EFFECT = json.loads((ROOT / "reports" / "score_effect.json").read_text())


@pytest.mark.parametrize("layer", LAYERS)
def test_every_feature_has_id_year_source_and_licence(layer):
    rows = [f["properties"] for f in LAYERS[layer]]
    assert rows and len({r["id"] for r in rows}) == len(rows)
    for r in rows:
        assert r["name"] and r["source"] and r["licence"].startswith("CC-BY")
        assert 2012 <= r["year"] <= 2025
        assert not {"tel", "phone", "contact", "email"} & set(r)


@pytest.mark.parametrize("layer", ["public_schools", "insured_health", "ev_charging"])
def test_points_lie_in_their_hexagon_in_the_city(layer):
    for f in LAYERS[layer]:
        p, (lon, lat) = f["properties"], f["geometry"]["coordinates"]
        assert p["hex_id"] in HEXES
        assert h3.latlng_to_cell(p["lat"], p["lon"], 8) == p["hex_id"]
        assert abs(lat - p["lat"]) < 1e-5 and abs(lon - p["lon"]) < 1e-5


def test_school_figures_are_possible():
    for f in LAYERS["public_schools"]:
        p = f["properties"]
        assert p["pupils"] > 0 and p["classes"] > 0 and p["year"] in (2012, 2014)
        assert abs(p["pupils_per_class"] - p["pupils"] / p["classes"]) < 0.06
        assert 1 < p["pupils_per_class"] < 120


def test_the_city_totals_match_the_layer():
    rows = [f["properties"] for f in LAYERS["public_schools"]]
    primary = [r for r in rows if r["type"] == "primary"]
    assert INFO["city"]["public_schools"] == len(rows)
    assert INFO["city"]["public_pupils"] == sum(r["pupils"] for r in rows)
    assert INFO["city"]["primary_pupils_per_class"] == round(sum(r["pupils"] for r in primary) / sum(r["classes"] for r in primary), 1)


def test_every_hexagon_has_a_record_and_a_wider_circle_never_has_less():
    assert set(AREAS) == HEXES
    for a in AREAS.values():
        assert 0 <= a["piped_water_2017_pct"] <= 100
        for small, big in (("500", "1000"), ("1000", "2000")):
            s, b = a["radius"][small], a["radius"][big]
            assert all(s[k] <= b[k] for k in ("public_schools", "public_pupils", "insured_health", "ev_charging"))
            assert set(s["bus_lines"]) <= set(b["bus_lines"])


def test_the_score_check_started_from_the_frozen_top5():
    top = json.loads((DATA / "domroy-data" / "final" / "top5.json").read_text())
    for service, e in EFFECT.items():
        assert [s["cell"] for s in e["top5_before"]] == [s["cell"] for s in top[service]["sites"][:5]]
        assert e["beyond_1km_after"] <= e["beyond_1km_before"]
