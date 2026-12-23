"""Download every raw source and record where it came from.

    python src/fetch.py            download what is missing
    python src/fetch.py --force    download everything again

Raw files are never edited. raw/inventory.json holds link, download date,
licence, version, size and SHA-256 checksum for each file.
"""
import hashlib
import json
import os
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import rasterio
import requests
from rasterio.windows import from_bounds

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
CFG = json.loads((ROOT / "config" / "settings.json").read_text())
YEAR = CFG["population_year"]
WP = "https://data.worldpop.org/GIS"
ODC = "https://data.opendevelopmentmekong.net"
HOT = "https://production-raw-data-api.s3.amazonaws.com/ISO3/KHM"
WFS = (ODC + "/geoserver/ODCambodia/ows?service=WFS&version=1.0.0&request=GetFeature"
       "&outputFormat=application/json&typeName=ODCambodia:")
HRSL = "https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/hrsl_general/hrsl_general-latest.vrt"
OSM_LICENCE = "ODbL 1.0, (c) OpenStreetMap contributors"

HTTP = [
    # (name, file, url, licence, version)
    ("WorldPop population", f"worldpop_total_{YEAR}.tif",
     f"{WP}/Population/Global_2015_2030/R2025A/{YEAR}/KHM/v1/100m/constrained/khm_pop_{YEAR}_CN_100m_R2025A_v1.tif",
     "CC BY 4.0", f"R2025A v1, {YEAR}"),
    *[(f"WorldPop ages {a} to {int(a) + 4}", f"worldpop_age{a}_{YEAR}.tif",
       f"{WP}/AgeSex_structures/Global_2015_2030/R2025A/{YEAR}/KHM/v1/100m/constrained/khm_t_{a}_{YEAR}_CN_100m_R2025A_v1.tif",
       "CC BY 4.0", f"R2025A v1, {YEAR}") for a in ("05", "10", "15")],
    *[(f"OpenStreetMap {t} ({g})", f"osm_{t}_{g}.zip", f"{HOT}/{t}_facilities/{g}/hotosm_khm_{t}_facilities_{g}_geojson.zip",
       OSM_LICENCE, "HOT export") for t in ("health", "education") for g in ("points", "polygons")],
    ("ODC health centres", "odc_health_centres_2010.csv",
     f"{ODC}/datastore/dump/d5a675d1-d502-48fb-8c33-5275a8ebe55e", "CC BY", "2010"),
    ("ODC upper secondary schools", "odc_lycees_2012.csv",
     f"{ODC}/datastore/dump/f06d3b4a-a670-4d3e-bec4-70aaf776843a", "CC BY", "2012"),
    ("ODC insured health facilities (NSSF)", "odc_nssf_2019.csv",
     f"{ODC}/datastore/dump/8ec617c8-a4a6-42b3-810c-92e8e000080e", "CC BY-SA 4.0", "2019"),
    ("ODC land price for property tax", "odc_land_price_2011.geojson",
     f"{ODC}/dataset/2a0f5f16-7c15-4e6b-a50f-5426fd947b4a/resource/6174007e-f582-4589-86a9-4ea7e7aeea73/download/land_price_for_immovable_property_tax.geojson",
     "CC BY-SA 4.0", "2011 values"),
    ("ODC commune boundaries", "odc_communes_2014.geojson", WFS + "basemap_commune", "CC BY", "2014"),
]


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_http(url, target):
    tmp = target.with_suffix(target.suffix + ".part")
    with requests.get(url, stream=True, timeout=90) as r:
        r.raise_for_status()
        modified = r.headers.get("Last-Modified", "")
        with open(tmp, "wb") as fh:
            for chunk in r.iter_content(1 << 20):
                fh.write(chunk)
    if target.suffix == ".zip":
        with zipfile.ZipFile(tmp) as z:
            if z.testzip():
                raise ValueError(f"damaged zip: {url}")
    tmp.rename(target)
    return modified


def fetch_hrsl(target):
    """Second population map, used only to test the ranking. Clipped to the study area."""
    url = HRSL
    with rasterio.open("/vsicurl/" + url) as src:
        w = from_bounds(*CFG["bbox"], transform=src.transform).round_offsets().round_lengths()
        a = src.read(1, window=w)
        prof = {"driver": "GTiff", "dtype": a.dtype, "count": 1, "height": a.shape[0], "width": a.shape[1],
                "crs": src.crs, "transform": src.window_transform(w), "nodata": src.nodata, "compress": "deflate"}
    tif = target.with_suffix(".tif")
    with rasterio.open(tif, "w", **prof) as dst:
        dst.write(a, 1)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:   # shared folders may add metadata to a bare image
        z.write(tif, tif.name)
    tif.unlink()
    return url


def overture_dataset(theme, kind):
    opts = {"anonymous": True, "region": "us-west-2"}
    proxy = os.environ.get("HTTPS_PROXY")
    if proxy:
        p = urlparse(proxy)
        opts["proxy_options"] = f"{p.scheme}://{p.netloc}"
    for var in ("AWS_CA_BUNDLE", "SSL_CERT_FILE", "REQUESTS_CA_BUNDLE"):
        if os.environ.get(var):
            opts["tls_ca_file_path"] = os.environ[var]
            break
    path = f"overturemaps-us-west-2/release/{CFG['overture_release']}/theme={theme}/type={kind}"
    return path, ds.dataset(path, filesystem=pafs.S3FileSystem(**opts), format="parquet")


def fetch_overture(theme, kind, columns, row_filter, target):
    path, data = overture_dataset(theme, kind)
    table = data.to_table(columns=columns, filter=row_filter)
    pq.write_table(table.sort_by("id"), target)
    return "s3://" + path


def main():
    force = "--force" in sys.argv
    RAW.mkdir(exist_ok=True)
    inv_path = RAW / "inventory.json"
    inventory = json.loads(inv_path.read_text()) if inv_path.exists() else {}
    failed = []

    def record(name, file, url, licence, version, modified=""):
        p = RAW / file
        inventory[file] = {
            "name": name, "url": url, "licence": licence, "version": version,
            "source_last_modified": modified, "bytes": p.stat().st_size, "sha256": sha256(p),
            "downloaded_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        inv_path.write_text(json.dumps(inventory, indent=2, ensure_ascii=False) + "\n")
        print("ok  ", file, p.stat().st_size)

    for name, file, url, licence, version in HTTP:
        if (RAW / file).exists() and file in inventory and not force:
            continue
        try:
            record(name, file, url, licence, version, fetch_http(url, RAW / file))
        except Exception as e:
            failed.append(file)
            print("FAIL", file, type(e).__name__, str(e)[:160])

    x0, y0, x1, y1 = CFG["bbox"]
    box = ((pc.field("bbox", "xmin") >= x0) & (pc.field("bbox", "xmax") <= x1)
           & (pc.field("bbox", "ymin") >= y0) & (pc.field("bbox", "ymax") <= y1))
    kh12 = (pc.field("country") == "KH") & (pc.field("region") == "KH-12")
    rel = CFG["overture_release"]
    jobs = [
        ("Overture places", "overture_places.parquet", "places", "place", None, box,
         "CDLA-Permissive-2.0 (some records Apache-2.0)"),
        ("Overture boundaries", "overture_boundaries.parquet", "divisions", "division_area", None, kh12,
         OSM_LICENCE),
        ("Overture water", "overture_water.parquet", "base", "water", ["id", "class", "geometry"],
         (pc.field("bbox", "xmin") <= x1) & (pc.field("bbox", "xmax") >= x0)
         & (pc.field("bbox", "ymin") <= y1) & (pc.field("bbox", "ymax") >= y0), OSM_LICENCE),
    ]
    for name, file, theme, kind, cols, flt, licence in jobs:
        if (RAW / file).exists() and file in inventory and not force:
            continue
        try:
            url = fetch_overture(theme, kind, cols, flt, RAW / file)
            record(name, file, url, licence, rel)
        except Exception as e:
            failed.append(file)
            print("FAIL", file, type(e).__name__, str(e)[:160])
    file = "hrsl_general.zip"
    if force or file not in inventory or not (RAW / file).exists():
        try:
            record("Meta high resolution population map", file, fetch_hrsl(RAW / file),
                   "CC BY 4.0", "hrsl_general-latest, clipped to the study area")
        except Exception as e:
            failed.append(file)
            print("FAIL", file, type(e).__name__, str(e)[:160])
    print(len(inventory), "files recorded;", "failed:", failed or "none")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
