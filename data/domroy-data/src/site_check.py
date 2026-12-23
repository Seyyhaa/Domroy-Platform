"""List what the data knows near each recommended site, for a person to check on a map."""
import json

import geopandas as gpd
import pandas as pd

import geo
from clean import gather
from geo import CFG, ROOT, UTM


def main():
    city, _ = geo.osm_boundaries()
    top = json.loads((ROOT / "final" / "top5.json").read_text())
    f = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    names = pd.read_csv(ROOT / "final" / "facilities.csv").set_index("id")
    official = geo.load_official()
    groups = {"health": ["health centres 2010", "insured health facilities 2019"], "education": ["upper secondary schools 2012"]}
    rows = []
    for s, t in top.items():
        raw = gather(s, city.buffer(CFG["context_buffer_m"]))
        unsure = raw[raw.kind == "unsure"]
        mine = f[f.service == s]
        lists = pd.concat([official[k] for k in groups[s]])
        for r in t["sites"]:
            p = gpd.GeoSeries(gpd.points_from_xy([r["lon"]], [r["lat"]]), crs=geo.LL).to_crs(UTM).iloc[0]

            def close(d, label):
                q = d.assign(m=d.distance(p)).query("m <= 1000").sort_values("m")
                return " | ".join(f"{label(x)} ({x.m:.0f} m)" for x in q.itertuples())
            o = lists.distance(p)
            rows.append({
                "service": s, "rank": r["rank"], "sangkat": r["sangkat"], "khan": r["khan"], "lat": r["lat"], "lon": r["lon"],
                "newly_reached": r["newly_reached"], "label": r["stability"]["label"],
                "nearest_counted_place": f"{r['nearest_now']['name'] or 'unnamed'} ({r['nearest_now']['distance_m']} m)",
                "nearest_official_place_m": round(o.min()),
                "unclear_records_within_1km": close(unsure, lambda x: x.name or "unnamed"),
                "placeholder_records_within_1km": close(mine[~mine.counts_for_coverage], lambda x: names.name[x.id]),
                "satellite_map": f"https://www.google.com/maps/@?api=1&map_action=map&center={r['lat']},{r['lon']}&zoom=16&basemap=satellite",
                "openstreetmap": f"https://www.openstreetmap.org/?mlat={r['lat']}&mlon={r['lon']}#map=16/{r['lat']}/{r['lon']}",
                "person_confirms": "", "checked_by": ""})
    d = pd.DataFrame(rows)
    # findings of the desk check of 22 December 2026 (building outlines, Sentinel-2 images, listings)
    note = pd.read_csv(ROOT / "config" / "site_review.csv").rename(columns={"cell_sangkat": "sangkat"})
    d["first"] = d.groupby(["service", "sangkat"]).cumcount()
    d = d.merge(note.assign(first=0), on=["service", "sangkat", "first"], how="left").drop(columns="first")
    d.to_csv(ROOT / "reports" / "site_check.csv", index=False, encoding="utf-8-sig")
    print(d.drop(columns=["satellite_map", "openstreetmap", "person_confirms", "checked_by", "finding", "lat", "lon"]).to_string())


if __name__ == "__main__":
    main()
