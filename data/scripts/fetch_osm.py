"""Optional: download OpenStreetMap health and education points for Phnom Penh.

Runs one Overpass API query and saves the raw JSON to data/raw/osm/overpass_facilities.json.
build.py merges it with Overture Places when the file exists. Needs internet access to
overpass-api.de (blocked in some sandboxes; works from a normal laptop).

    python data/scripts/fetch_osm.py

Manual alternative: paste the query printed by `python data/scripts/fetch_osm.py --print`
into https://overpass-turbo.eu, run it, then Export > "raw OSM data" and save the file as
data/raw/osm/overpass_facilities.json.
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

import requests

import config

OVERPASS_URL = "https://overpass-api.de/api/interpreter"


def query() -> str:
    xmin, ymin, xmax, ymax = config.BBOX
    bbox = f"{ymin},{xmin},{ymax},{xmax}"
    amenities = "|".join(config.OSM_AMENITY_MAP)
    return (
        "[out:json][timeout:180];\n"
        "(\n"
        f'  nwr["amenity"~"^({amenities})$"]({bbox});\n'
        f'  nwr["healthcare"~"^(hospital|clinic|doctor|pharmacy)$"]({bbox});\n'
        ");\n"
        "out center tags;\n"
    )


def main() -> None:
    if "--print" in sys.argv:
        print(query())
        return
    out_dir = config.RAW / "osm"
    out_dir.mkdir(parents=True, exist_ok=True)
    resp = requests.post(OVERPASS_URL, data={"data": query()}, timeout=300,
                         headers={"User-Agent": "domroy-data-pipeline/0.1"})
    resp.raise_for_status()
    payload = resp.json()
    payload["_fetched_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    target = out_dir / "overpass_facilities.json"
    target.write_text(json.dumps(payload))
    print(f"{len(payload.get('elements', []))} OSM elements -> {target.relative_to(config.REPO)}")


if __name__ == "__main__":
    main()
