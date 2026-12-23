"""Gate 1: is the cleaned data ready for scoring? Writes reports/gate1.json."""
import json
import sys

import geopandas as gpd
import numpy as np
import pandas as pd

import geo
from clean import gather
from geo import CFG, ROOT


def main():
    f = pd.read_csv(ROOT / "final" / "facilities.csv")
    shapes = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    d = pd.read_parquet(ROOT / "final" / "squares.parquet")
    city, _ = geo.osm_boundaries()
    near = city.buffer(CFG["context_buffer_m"])
    out = {}
    # every official place must be in the table
    official = geo.load_official()
    ids = ";".join(f.source_ids)
    out["official_places_in_table"] = {k: [sum(f"official:{k}#{i}" in ids for i in range(len(v))), len(v)]
                                       for k, v in official.items()}
    # how much do doubtful records matter? strict = seen in OSM or an official list; loose = add every doubtful one
    r = CFG["main_radius_m"]
    xy = d[["x", "y"]].to_numpy()
    out["range_beyond_1000m"] = {}
    for s, who in (("health", "people"), ("education", "children_5_17")):
        g = f[f.service == s]
        sh = shapes.set_index("id").geometry
        w = d[who].to_numpy()
        doubtful = gather(s, near)
        doubtful = doubtful[doubtful.kind == "unsure"].geometry
        sets = {
            "strict": sh[g[g.counts_for_coverage & g.sources.str.contains("osm|official")].id],
            "without_official_only": sh[g[g.counts_for_coverage & (g.sources != "official")].id],
            "main": sh[g[g.counts_for_coverage].id],
            "loose": pd.concat([sh[g.id], doubtful])}
        out["range_beyond_1000m"][s] = {}
        for k, geoms in sets.items():
            far = geo.nearest_m(xy, geoms) > r
            out["range_beyond_1000m"][s][k] = {"places": len(geoms), "count": round(float(w[far].sum())),
                                               "pct": round(100 * float(w[far].sum() / w.sum()), 1)}
    (ROOT / "reports" / "gate1.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(out, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
