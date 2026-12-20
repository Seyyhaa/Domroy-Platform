"""Download population for the Phnom Penh window into data/raw/population/.

Default source: Meta / CIESIN High Resolution Settlement Layer (HRSL), ~30 m cells,
read as a window from the public Cloud-Optimized GeoTIFF on AWS (CC BY 4.0).

WorldPop is the source named in docs/01_data.md. If you download the WorldPop
Cambodia 100 m GeoTIFF by hand (see data/README.md), put it in
data/raw/population/worldpop/ and build.py will use it instead.

    python data/scripts/fetch_population.py
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone

import numpy as np
import rasterio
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


def main() -> None:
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
