"""Download Overture Maps data for the Phnom Penh window into data/raw/overture/.

Reads the public Overture GeoParquet release straight from S3 (anonymous, no account).
Output files are never edited afterwards; build.py reads them.

    python data/scripts/fetch_overture.py
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import pyarrow.parquet as pq

import config

LAYERS = {
    # name: (theme, type, columns, extra filter)
    "division_area": ("divisions", "division_area",
                      ["id", "geometry", "names", "subtype", "admin_level", "country", "region", "sources"],
                      pc.field("country") == "KH"),
    "place": ("places", "place",
              ["id", "geometry", "names", "confidence", "operating_status", "basic_category",
               "taxonomy", "sources", "brand", "websites", "socials", "phones", "emails",
               "addresses"], None),
    "land_use": ("base", "land_use",
                 ["id", "geometry", "names", "subtype", "class", "sources"],
                 pc.field("subtype").isin(["education", "medical"])),
    "segment": ("transportation", "segment",
                ["id", "geometry", "subtype", "class"],
                pc.field("subtype") == "road"),
}


def bbox_filter():
    xmin, ymin, xmax, ymax = config.BBOX
    return ((pc.field("bbox", "xmin") < xmax) & (pc.field("bbox", "xmax") > xmin)
            & (pc.field("bbox", "ymin") < ymax) & (pc.field("bbox", "ymax") > ymin))


def main() -> None:
    out_dir = config.RAW / "overture"
    out_dir.mkdir(parents=True, exist_ok=True)
    s3 = pafs.S3FileSystem(anonymous=True, region=config.OVERTURE_REGION)
    manifest = {"release": config.OVERTURE_RELEASE, "bbox": config.BBOX,
                "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "files": {}}
    for name, (theme, typ, cols, extra) in LAYERS.items():
        path = f"{config.OVERTURE_BUCKET}/release/{config.OVERTURE_RELEASE}/theme={theme}/type={typ}/"
        dataset = ds.dataset(path, filesystem=s3, format="parquet")
        flt = bbox_filter() if extra is None else bbox_filter() & extra
        table = dataset.to_table(filter=flt, columns=cols)
        target = out_dir / f"{name}.parquet"
        pq.write_table(table, target)
        manifest["files"][name] = {"rows": table.num_rows, "source": f"s3://{path}"}
        print(f"{name}: {table.num_rows} rows -> {target.relative_to(config.REPO)}")
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
