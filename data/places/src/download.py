"""Download the raw sources this layer adds to the frozen release.

    python src/download.py [--force]

Run `make raw` in data/domroy-data first: Overture places, boundaries and the official lists come from there.
raw/inventory.json records link, licence, version, size and checksum of every file. Raw files are never edited.
"""
import json
import sys
from datetime import datetime, timezone

import pyarrow.compute as pc

from common import CFG, RAW, write_json
import fetch  # the frozen release's downloader

HOT = "https://production-raw-data-api.s3.amazonaws.com/ISO3/KHM"
ODC = "https://data.opendevelopmentmekong.net"
ODBL = "ODbL-1.0"

HTTP = [
    # (name, file, url, licence, version)
    *[(f"OpenStreetMap shops and amenities ({g})", f"osm_poi_{g}.zip",
       f"{HOT}/points_of_interest/{g}/hotosm_khm_points_of_interest_{g}_geojson.zip", ODBL, "HOT export")
      for g in ("points", "polygons")],
    ("Open Development Cambodia bus stops (English names)", "odc_bus_stops_en.csv",
     f"{ODC}/datastore/dump/1e34ee6c-e620-4156-8909-b894dfb19082", "CC-BY", "city bus brochure, December 2018"),
    ("Open Development Cambodia bus stops (Khmer names)", "odc_bus_stops_km.csv",
     f"{ODC}/datastore/dump/77a7df3e-35b9-4ab0-a172-71b074255a8a", "CC-BY", "city bus brochure, December 2018"),
    ("Open Development Cambodia post offices", "odc_post_offices.geojson",
     f"{ODC}/dataset/78c831ad-30e5-4604-9349-60dffba5676c/resource/6ae0dec0-0247-42dd-bf7d-f8ae1bcc6a98"
     "/download/cambodia_post_office.geojson", "CC-BY-3.0-IGO", "January 2018"),
]
COLUMNS = ["id", "subtype", "class", "names", "sources", "geometry"]


def main():
    force = "--force" in sys.argv
    RAW.mkdir(exist_ok=True)
    path = RAW / "inventory.json"
    inventory = json.loads(path.read_text()) if path.exists() else {}

    def record(name, file, url, licence, version, modified=""):
        target = RAW / file
        inventory[file] = {
            "name": name, "url": url, "licence": licence, "version": version, "source_last_modified": modified,
            "bytes": target.stat().st_size, "sha256": fetch.sha256(target),
            "downloaded_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        write_json(path, inventory, indent=2)
        print("ok  ", file, target.stat().st_size)

    for name, file, url, licence, version in HTTP:
        if force or file not in inventory or not (RAW / file).exists():
            record(name, file, url, licence, version, fetch.fetch_http(url, RAW / file))
    x0, y0, x1, y1 = CFG["bbox"]
    box = ((pc.field("bbox", "xmin") <= x1) & (pc.field("bbox", "xmax") >= x0)
           & (pc.field("bbox", "ymin") <= y1) & (pc.field("bbox", "ymax") >= y0))
    for kind in ("infrastructure", "land_use"):
        file = f"overture_{kind}.parquet"
        if force or file not in inventory or not (RAW / file).exists():
            url = fetch.fetch_overture("base", kind, COLUMNS, box, RAW / file)
            record(f"OpenStreetMap {kind.replace('_', ' ')} through Overture Maps", file, url, ODBL,
                   CFG["overture_release"])


if __name__ == "__main__":
    main()
