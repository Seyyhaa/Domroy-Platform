"""Compare both population maps with the 2008 and 2019 censuses in the outer Sangkats."""
import json

import geopandas as gpd
import numpy as np
import pandas as pd

import geo
from clean import named_communes
from geo import ROOT, UTM
from score import hrsl_squares


def main():
    city, _ = geo.osm_boundaries()
    c = pd.read_csv(ROOT / "config" / "census_2019.csv", comment="#", dtype={"com_code": str}).set_index("com_code")
    sq = pd.read_parquet(ROOT / "final" / "squares.parquet")
    c["worldpop_2025"] = sq.groupby(sq.com_code.astype(str)).people.sum().round()
    hx, hp = hrsl_squares(city)
    com = named_communes()
    h = gpd.sjoin(gpd.GeoDataFrame({"p": hp}, geometry=gpd.points_from_xy(*hx.T), crs=UTM), com[["com_code", "geometry"]])
    c["meta"] = h.groupby(h.com_code.astype(str)).p.sum().round()
    assert c.notna().all().all()

    def fit(a, b):
        r = np.log(c[a] / c[b])
        return {"median_ratio": round(float(np.exp(r.median())), 2), "lowest": round(float(np.exp(r.min())), 2),
                "highest": round(float(np.exp(r.max())), 2), "correlation_of_logs": round(float(np.corrcoef(np.log(c[a]), np.log(c[b]))[0, 1]), 3)}
    out = {"sangkats": len(c), "worldpop_vs_2019": fit("worldpop_2025", "census_2019"),
           "meta_vs_2019": fit("meta", "census_2019"), "meta_vs_2008": fit("meta", "census_2008")}
    c.to_csv(ROOT / "reports" / "census_check.csv")
    (ROOT / "reports" / "census_check.json").write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
