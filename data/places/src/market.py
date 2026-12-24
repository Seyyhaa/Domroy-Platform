"""Count places around every map area and score the types the open data covers well enough.

    python src/market.py    writes final/place_areas.json, final/place_types.json and reports/coverage.csv

The formula is the frozen release's (data/domroy-data/src/business.py), used without changes:
    residents_per_shop = people within the radius / (places of the type within the radius + 1)
    room_score = share of areas, 0 to 100, that this area beats on residents_per_shop
Coffee shops, restaurants and pharmacies keep their frozen results, so they are not in place_areas.json.
Clinics and schools belong to the service-gap engine, so they are not scored here either.

A type gets a room_score only when all of these hold. Otherwise the app shows counts.
    1. It is a kind of business.
    2. The city has at least MIN_PLACES of them.
    3. At least MIN_OSM of them have a name in OpenStreetMap, so the two sources can be compared.
    4. At least MIN_FOUND of those are in Overture too. Below that, too many places are missing from the data.
MIN_FOUND lies between pharmacies, which the frozen release refuses to score, and coffee shops, which it scores.
"""
import json

import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

from common import CFG, CONFIG, FROZEN, FROZEN_BUSINESS, LL, ROOT, RULES, TYPES, UTM, write_json
from build import places
from business import MIN_PEOPLE, percentile
from score import cover_matrix

MIN_PLACES, MIN_OSM, MIN_FOUND = 100, 20, 0.10
SERVICES = ("health_facility", "school", "kindergarten")
PHARMACY_NOTE = json.loads((FROZEN / "config" / "business_types.json").read_text())["pharmacy"]["no_score"]


def coverage(f):
    """How many places each source has in the city, and how many are in both."""
    c = f[f.in_city]
    osm, overture = c.source_ids.str.contains("osm:"), c.source_ids.str.contains("overture:")
    named = osm & c.name.notna()
    rows = []
    for k in TYPES:
        t = c["type"] == k
        n = int((t & named).sum())
        both = int((t & named & overture).sum())
        rows.append(dict(type=k, places=int(t.sum()), in_overture=int((t & overture).sum()), in_osm=int((t & osm).sum()),
                         named_in_osm=n, of_those_in_overture=both, share_found=round(both / n, 3) if n else None))
    return pd.DataFrame(rows).set_index("type")


def verdict(kind, row, scored=0):
    """(has_score, note) for one type. scored is the number of places a frozen score counts."""
    if kind == "pharmacy":
        return False, PHARMACY_NOTE
    if kind in FROZEN_BUSINESS:
        return True, (f"The score was frozen on 23 December 2026 and counts {scored:,} places. {row.places - scored:,} more, "
                      "mostly from OpenStreetMap, are on the map but not in the score.")
    if not TYPES[kind]["business"]:
        return False, "Not a business to open, so it is shown as a count only."
    if row.places < MIN_PLACES:
        return False, "Too few of these are in the open data to score this type."
    if row.named_in_osm < MIN_OSM:
        return False, "Only one source covers this type, so its coverage can't be checked. Shown as a count only."
    if row.share_found < MIN_FOUND:
        return False, "Too many of these are missing from the open data to score this type."
    return True, None


def points(f):
    p = gpd.GeoSeries(gpd.points_from_xy(f.lon, f.lat), crs=LL).to_crs(UTM)
    return np.c_[p.x, p.y]


def numbers(values, ok):
    return [round(float(v)) if o else None for v, o in zip(values, ok)]


def main():
    f = pd.read_csv(ROOT / "final" / "places.csv")
    cover = coverage(f)
    cover["has_score"] = [verdict(k, r)[0] for k, r in cover.iterrows()]
    cover.reset_index().to_csv(ROOT / "reports" / "coverage.csv", index=False)

    out = []
    for k, t in TYPES.items():
        has, note = verdict(k, cover.loc[k], int((f.in_city & f.frozen & (f["type"] == k)).sum()))
        out.append({"id": k, "name": t["name"], "name_km": t["name_km"], "group": t["group"],
                    "places": int(cover.places[k]), "has_score": has, **({"note": note} if note else {})})
    write_json(ROOT / "final" / "place_types.json", {"groups": CONFIG["groups"], "place_types": out}, indent=1)

    more = places(RULES["low_overture_confidence"])[0]      # doubtful records added, to test each score
    cells = json.loads((FROZEN / "final" / "business_areas.json").read_text())      # same areas, same order
    centre = points(pd.DataFrame({"lat": [c["lat"] for c in cells], "lon": [c["lon"] for c in cells]}))
    sq = pd.read_parquet(FROZEN / "final" / "squares.parquet")
    result = {"cells": [c["cell"] for c in cells], "people_within": {}, "demand_score": {}, "types": {}}
    people, ok = {}, {}
    for r in CFG["radii_m"]:
        people[r] = cover_matrix(centre, sq[["x", "y"]].to_numpy(), r) @ sq.people.to_numpy()
        ok[r] = people[r] >= MIN_PEOPLE
        result["people_within"][r] = numbers(people[r], np.ones(len(cells), bool))
        result["demand_score"][r] = numbers(percentile(people[r], ok[r]), ok[r])
    for t in out:
        k = t["id"]
        if k in FROZEN_BUSINESS or k in SERVICES:
            continue
        near, low = (cKDTree(points(x[x["type"] == k])) for x in (f, more))
        result["types"][k] = {}
        for r in CFG["radii_m"]:
            n = np.array([len(x) for x in near.query_ball_point(centre, r)])
            row = {"competitors": n.tolist()}
            if t["has_score"]:
                per = people[r] / (n + 1)
                room = percentile(per, ok[r])
                n_low = np.array([len(x) for x in low.query_ball_point(centre, r)])
                steady = np.abs(percentile(people[r] / (n_low + 1), ok[r]) - room) <= 10
                row |= {"residents_per_shop": numbers(per, ok[r]), "room_score": numbers(room, ok[r]),
                        "room_steady": [bool(s) if o else None for s, o in zip(steady, ok[r])]}
            result["types"][k][r] = row
    write_json(ROOT / "final" / "place_areas.json", result, separators=(",", ":"))
    print(cover.to_string())


if __name__ == "__main__":
    main()
