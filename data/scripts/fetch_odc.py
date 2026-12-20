"""Download Sangkat (commune) boundaries from Open Development Cambodia.

Uses ODC's public GeoServer (WFS) and saves the Phnom Penh window, unchanged, to
data/raw/odc/communes.geojson.

Layer: ODCambodia:VI_com_2015 (commune polygons with English/Khmer names and codes,
2015 boundaries, 96 Sangkats in Phnom Penh; served in UTM 48N). Khans are assigned by
location in build.py.

    python data/scripts/fetch_odc.py
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

import requests

import config

WFS = "https://data.opendevelopmentmekong.net/geoserver/ODCambodia/wfs"
LAYERS = {"communes": "ODCambodia:VI_com_2015"}


def main() -> None:
    out_dir = config.RAW / "odc"
    out_dir.mkdir(parents=True, exist_ok=True)
    xmin, ymin, xmax, ymax = config.BBOX
    manifest = {"source": WFS, "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "layers": LAYERS}
    for name, layer in LAYERS.items():
        params = {"service": "WFS", "version": "1.0.0", "request": "GetFeature", "typeName": layer,
                  "outputFormat": "application/json", "bbox": f"{xmin},{ymin},{xmax},{ymax},EPSG:4326"}
        resp = requests.get(WFS, params=params, timeout=300)
        resp.raise_for_status()
        data = resp.json()
        target = out_dir / f"{name}.geojson"
        target.write_text(json.dumps(data))
        print(f"{name}: {len(data['features'])} features -> {target.relative_to(config.REPO)}")
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
