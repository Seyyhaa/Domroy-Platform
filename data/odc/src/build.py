"""Turn the raw Open Development Cambodia files into map layers and one record per hexagon.

    python src/build.py    writes final/*.geojson, final/layers.json, final/areas.json and reports/clean.json

No value is estimated. An unknown value stays empty, and every feature keeps its source, licence and year.
"""
import json
import re

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
from shapely import set_precision

from common import CFG, CLEAN, FINAL, LL, RAW, REPORTS, SOURCES, UTM, geo, write_json

LEVELS = {"Pre school": "preschool", "Primary": "primary", "College": "lower secondary", "Lycee G7-12": "secondary"}
# The English list has spelling mistakes that a reader would notice.
TYPOS = {r"\bClinin\b": "Clinic", r"\bManternity\b": "Maternity", r"\bMatnertiy\b": "Maternity"}
SHARE_FULL = 100


def number(series):
    return pd.to_numeric(series.astype(str).str.replace(",", ""), errors="coerce")


def in_city(d, report, name):
    """Add hexagon and Sangkat, and keep only what lies in the city."""
    d = d.to_crs(UTM).reset_index(drop=True)
    ll = d.to_crs(LL).geometry
    d["lat"], d["lon"] = ll.y.round(6), ll.x.round(6)
    d["hex_id"] = [h3.latlng_to_cell(a, b, CFG["h3_resolution"]) for a, b in zip(d.lat, d.lon)]
    sangkats = gpd.read_file(CLEAN / "sangkats.geojson").to_crs(UTM)[["sangkat_id", "geometry"]]
    near = gpd.sjoin_nearest(d[["geometry"]], sangkats, max_distance=300)
    d["sangkat_id"] = near[~near.index.duplicated()].sangkat_id.reindex(d.index)
    keep = d.sangkat_id.notna() & d.hex_id.isin(HEXES.hex_id)
    report[name] = {"read": len(d), "outside_the_city": int((~keep).sum()), "kept": int(keep.sum())}
    return d[keep].reset_index(drop=True)


def schools(report):
    new = gpd.read_file(f"zip://{RAW / 'schools_2014.zip'}")
    new = new[new.PROVINCE == "Phnom Penh"].copy()
    old = pd.concat([pd.read_csv(RAW / f"schools_2012_{k}.csv") for k in ("primary", "secondary")])
    old = old[old.PROVINCE == "Phnom Penh"].drop_duplicates("map_id").set_index("map_id")
    new["code"] = new.SCHOOL_COD.astype(float).astype("int64")
    if not new.code.is_unique or set(new.code) != set(old.index):
        raise ValueError("the 2012 and 2014 school lists no longer hold the same schools")
    flood = json.loads((RAW / "schools_flood_2013.geojson").read_text())["features"]
    flooded = {int(f["properties"]["SCHOOL_COD"]) for f in flood}
    pupils, classes, teachers = number(new.Total_enro), number(new.Total_clas), number(new.Total_Teac)
    known = (pupils > 0) & (classes > 0)      # a zero in 2014 means the school was not matched that year
    past = old.loc[new.code]
    d = gpd.GeoDataFrame({
        "id": [f"odc-school-{c}" for c in new.code], "name": new.SCHOOL_NAM.map(geo.clean_name),
        "type": new.SCHOOL_TYP.map(LEVELS),
        "pupils": np.where(known, pupils, past.Enrol).astype(int),
        "classes": np.where(known, classes, past.CLASSES).astype(int),
        "teachers": np.where(known, teachers, past.Teach_staf).astype(int),
        "year": np.where(known, 2014, 2012), "flood_2013": new.code.isin(flooded)}, geometry=new.geometry)
    d["pupils_per_class"] = (d.pupils / d.classes).round(1)
    d = in_city(d, report, "public_schools")
    report["public_schools"] |= {"figures_from_2014": int((d.year == 2014).sum()), "figures_from_2012": int((d.year == 2012).sum()),
                                 "in_2013_flood_area": int(d.flood_2013.sum())}
    return d


def health(report):
    en, km = (pd.read_csv(RAW / f"nssf_health_{k}.csv") for k in ("en", "km"))
    en = en[en.province.str.contains("Phnom Penh", na=False)]
    names_km = km.drop_duplicates("map_id").set_index("map_id").name.map(geo.clean_name)
    name = en.name.map(geo.clean_name)
    for wrong, right in TYPOS.items():
        name = name.str.replace(wrong, right, regex=True)
    kind = [("health centre" if re.search(r"Health Center$", n) and "Child" not in n
             else "hospital" if "Hospital" in n or "Child Health Center" in n else "clinic") for n in name]
    note = en.note.fillna("")
    d = gpd.GeoDataFrame({
        "id": [f"odc-nssf-{i}" for i in en.map_id], "name": name, "name_km": names_km.reindex(en.map_id).to_numpy(),
        "type": kind, "year": 2019,
        # the source placed these on the middle of a village or commune
        "approximate": note.str.contains("cannot found real location")},
        geometry=gpd.points_from_xy(en.long, en.lat), crs=LL)
    d = in_city(d, report, "insured_health")
    report["insured_health"]["approximate_position"] = int(d.approximate.sum())
    return d


def chargers(report):
    e = gpd.read_file(RAW / "ev_stations.geojson").drop_duplicates(["latitude", "longitude"])
    d = gpd.GeoDataFrame({
        "id": [f"odc-ev-{a:.5f}-{b:.5f}" for a, b in zip(e.latitude, e.longitude)],
        "name": e["location name"].map(geo.clean_name), "type": "EV charging",
        "plugs": e["plug types"].map(geo.clean_name), "hours": e["operation time"].map(geo.clean_name),
        "year": 2025}, geometry=gpd.points_from_xy(e.longitude, e.latitude), crs=LL)
    return in_city(d, report, "ev_charging")


def buses(report):
    b = gpd.read_file(RAW / "bus_lines.geojson").to_crs(UTM)
    b["name"] = b.name.map(geo.clean_name)
    order = b.name.str.extract(r"(\d+)(\w?)")
    b = b.assign(n=order[0].astype(int), letter=order[1]).sort_values(["n", "letter"])
    d = gpd.GeoDataFrame({
        "id": [f"odc-bus-{n.split()[-1].lower()}" for n in b.name], "name": b.name, "type": "bus line",
        "from": b.departure.map(geo.clean_name), "to": b.terminal.map(geo.clean_name),
        "every": b.frequency.where(b.frequency != "Not found"), "year": 2018}, geometry=b.geometry)
    report["bus_lines"] = {"read": len(b), "kept": len(d)}
    return d.reset_index(drop=True)


def water(report):
    w = gpd.read_file(RAW / "water_coverage.geojson").to_crs(UTM)
    now = w[w.status == "Current in 2017"]
    report["piped_water"] = {"read": len(w), "kept": len(now), "left_out": "the plan for 2020, because it is a plan"}
    return gpd.GeoDataFrame({"id": ["odc-water-2017"], "name": ["Piped water area"], "type": "piped water area",
                             "year": 2017}, geometry=now.geometry.to_list(), crs=UTM)


def save(name, d):
    """One GeoJSON per layer. Lines and areas are rounded to about 1 m."""
    source = SOURCES[name]
    d = d.to_crs(LL)
    d["geometry"] = set_precision(d.geometry.array, 0.00001) if name in ("bus_lines", "piped_water") else d.geometry
    features = []
    for row in d.drop(columns="geometry").to_dict("records"):
        properties = {k: (None if pd.isna(v) else v.item() if hasattr(v, "item") else v) for k, v in row.items()}
        features.append({"type": "Feature", "properties": {**properties, "source": source["name"], "licence": source["licence"]},
                         "geometry": None})
    for f, g in zip(features, d.geometry):
        f["geometry"] = json.loads(gpd.GeoSeries([g]).to_json(drop_id=True))["features"][0]["geometry"]
    write_json(FINAL / f"{name}.geojson", {"type": "FeatureCollection", "features": features}, separators=(",", ":"))


def areas(layers):
    centre = gpd.GeoSeries(gpd.points_from_xy(HEXES.lon, HEXES.lat), crs=LL).to_crs(UTM)
    shapes = HEXES.to_crs(UTM).geometry
    covered = shapes.intersection(layers["piped_water"].geometry.iloc[0]).area / shapes.area
    sch, hea, ev, bus = (layers[k] for k in ("public_schools", "insured_health", "ev_charging", "bus_lines"))
    exact = hea[~hea.approximate].reset_index(drop=True)
    out = {}
    for i, hex_id in enumerate(HEXES.hex_id):
        p = centre[i]
        ds, dh, de, db = (x.geometry.distance(p) for x in (sch, exact, ev, bus))
        row = {"piped_water_2017_pct": round(SHARE_FULL * float(covered[i])),
               "nearest_public_school_m": round(float(ds.min())), "nearest_insured_health_m": round(float(dh.min())), "radius": {}}
        for r in CFG["radii_m"]:
            s = sch[ds <= r]
            primary = s[s["type"] == "primary"]
            row["radius"][str(r)] = {
                "public_schools": len(s), "public_pupils": int(s.pupils.sum()), "primary_schools": len(primary),
                "primary_pupils_per_class": round(float(primary.pupils.sum() / primary.classes.sum()), 1) if len(primary) else None,
                "schools_in_2013_flood_area": int(s.flood_2013.sum()),
                "insured_health": int((dh <= r).sum()), "ev_charging": int((de <= r).sum()),
                "bus_lines": bus.name[db <= r].to_list()}
        out[hex_id] = row
    return out


def main():
    report = {}
    layers = {"public_schools": schools(report), "insured_health": health(report), "bus_lines": buses(report),
              "piped_water": water(report), "ev_charging": chargers(report)}
    for name, d in layers.items():
        save(name, d)
    p = layers["public_schools"]
    p = p[p["type"] == "primary"]
    city = {"primary_pupils_per_class": round(float(p.pupils.sum() / p.classes.sum()), 1),
            "public_schools": len(layers["public_schools"]), "public_pupils": int(layers["public_schools"].pupils.sum())}
    text = json.loads((FINAL.parent / "config" / "layers.json").read_text())
    write_json(FINAL / "layers.json", {
        "attribution": "Open Development Cambodia", "city": city,
        "layers": [{**t, "features": len(layers[t["id"]]), "source": {k: SOURCES[t["id"]][k] for k in ("name", "publisher", "dataset", "licence")},
                    **({"also_uses": [{k: SOURCES[x][k] for k in ("name", "publisher", "dataset", "licence")} for x in t["also"]]} if "also" in t else {})}
                   for t in text]}, indent=2)
    write_json(FINAL / "areas.json", areas(layers), separators=(",", ":"))
    write_json(REPORTS / "clean.json", report, indent=2)
    print(json.dumps({**report, "city": city}, indent=1))


HEXES = gpd.read_file(CLEAN / "hexes.geojson")

if __name__ == "__main__":
    main()
