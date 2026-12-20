"""Download population for the Phnom Penh window into data/raw/population/.

Default source: Meta / CIESIN High Resolution Settlement Layer (HRSL), ~30 m cells,
read as a window from the public Cloud-Optimized GeoTIFF on AWS (CC BY 4.0).

With --worldpop it also downloads WorldPop (the source named in docs/01_data.md):
Cambodia 2025, 100 m, constrained, release R2025A (CC BY 4.0, ~20 MB) into
data/raw/population/worldpop/. build.py prefers WorldPop when that file exists.

    python data/scripts/fetch_population.py [--worldpop]
"""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone

import numpy as np
import rasterio
import requests
from rasterio.windows import from_bounds

import config


def gdal_env() -> dict[str, str]:
    env = {"GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR", "GDAL_HTTP_MAX_RETRY": "4"}
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if proxy:
        env["GDAL_HTTP_PROXY"] = proxy.split("://", 1)[-1]
    for var in ("CURL_CA_BUNDLE", "SSL_CERT_FILE"):
        if os.environ.get(var):
            env["CURL_CA_BUNDLE"] = os.environ[var]
            break
    return env


def fetch_worldpop() -> None:
    out_dir = config.RAW / "population" / "worldpop"
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / config.WORLDPOP_URL.rsplit("/", 1)[-1]
    with requests.get(config.WORLDPOP_URL, stream=True, timeout=600) as resp:
        resp.raise_for_status()
        with target.open("wb") as fh:
            for chunk in resp.iter_content(1 << 20):
                fh.write(chunk)
    meta = {"source": config.WORLDPOP_URL,
            "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    (out_dir / "manifest.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(f"WorldPop -> {target.relative_to(config.REPO)}")


def main() -> None:
    if "--worldpop" in sys.argv:
        fetch_worldpop()
    out_dir = config.RAW / "population"
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / "hrsl_phnom_penh.tif"
    with rasterio.Env(**gdal_env()), rasterio.open("/vsicurl/" + config.HRSL_URL) as src:
        window = from_bounds(*config.BBOX, transform=src.transform).round_offsets().round_lengths()
        data = src.read(1, window=window).astype("float32")
        profile = {
            "driver": "GTiff", "dtype": "float32", "count": 1, "nodata": np.nan,
            "width": data.shape[1], "height": data.shape[0], "crs": src.crs,
            "transform": src.window_transform(window), "compress": "deflate",
        }
    with rasterio.open(target, "w", **profile) as dst:
        dst.write(data, 1)
    total = float(np.nansum(data))
    meta = {"source": config.HRSL_URL, "bbox": config.BBOX, "people_in_window": round(total),
            "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    (out_dir / "hrsl_manifest.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(f"HRSL window {data.shape} with {total:,.0f} people -> {target.relative_to(config.REPO)}")


if __name__ == "__main__":
    main()
