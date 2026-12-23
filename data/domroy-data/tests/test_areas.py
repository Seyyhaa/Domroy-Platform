import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_areas_agree_with_the_site_ranking():
    areas = {a["cell"]: a for a in json.loads((ROOT / "final" / "areas.json").read_text())}
    for s, t in json.loads((ROOT / "final" / "top5.json").read_text()).items():
        for r in t["sites"]:
            a = areas[r["cell"]][s]
            assert a["radius"]["1000"]["newly_reached"] == r["reached_on_its_own"]["main"]
            assert a["radius"]["1000"]["competitors"] == r["facilities_within"]["1000"]
            assert a["nearest"][0]["distance_m"] == r["nearest_now"]["distance_m"]
        for a in areas.values():
            near = [n["distance_m"] for n in a[s]["nearest"]]
            assert near == sorted(near)
            assert all(0 <= v["score"] <= 100 and v["newly_reached"] <= v["people_within"] for v in a[s]["radius"].values())
