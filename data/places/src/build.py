"""Turn the raw sources into one clean table of places.

    python src/build.py    writes final/places.csv, final/sources.json, reports/clean.json and reports/*.csv

Steps, in order. The number of records each step removes is written to reports/clean.json.
1. Keep records in the city and 3 km around it, so shops across the border still count as competitors.
2. Take over the frozen coffee shops, restaurants, pharmacies, clinics and schools unchanged.
3. Remove closed places, records without a name, online-only pages, adverts, points shared by ten or more
   places, and Overture records below 0.5 confidence.
4. Give every record one type, from its category or map tag. A name that clearly says another type wins.
5. Merge records of the same place. All source ids stay on the merged row.
Nothing is invented: a value that no source gives stays empty.
"""
import functools
import hashlib
import json
import re
import zipfile
from collections import Counter

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
from rapidfuzz import fuzz
from scipy.spatial import cKDTree

from common import (CFG, CONFIG, FACILITIES, FROZEN, FROZEN_BUSINESS, FROZEN_RAW, LL, RAW, ROOT, RULES, TYPES, UTM, geo,
                    write_json)
import clean  # the frozen release's name rules, found through common

WORDS = {k: re.compile(t["name_words"], re.I) for k, t in TYPES.items() if "name_words" in t}
DROP = {k: re.compile(t["drop"], re.I) for k, t in TYPES.items() if "drop" in t}
NOT_A_PLACE = re.compile(RULES["not_a_place"], re.I)
OTHER_TRADE = re.compile(RULES["other_trade"], re.I)
BY_CATEGORY = {c: k for k, t in TYPES.items() for c in t["overture"]}
BY_TAG = {tag: k for k, t in TYPES.items() for tag in t["osm"]}
ALSO_FITS = {k: re.compile(t["also_fits"], re.I) for k, t in TYPES.items() if "also_fits" in t}
GENERIC = set(RULES["generic_categories"])
APART = {"atm", "parking", "bus_stop", "bus_station", "park"}    # may stand at a place with the same name
LICENCE = {"cdla-permissive-2.0": "CDLA-Permissive-2.0", "apache-2.0": "Apache-2.0", "cc0-1.0": "CC0-1.0"}
TAGS = ("shop", "amenity", "tourism")
COLUMNS = ["sid", "type", "name", "name_en", "rule", "location", "rank", "confidence", "brand", "opening_hours",
           "source", "licence", "frozen", "geometry"]


def point_frame(rows):
    return gpd.GeoDataFrame(pd.DataFrame(rows, columns=COLUMNS), geometry="geometry", crs=UTM)


def type_by_name(name):
    """The types whose words are in the name, without those the name rules out."""
    return [k for k, w in WORDS.items() if w.search(name) and not (k in DROP and DROP[k].search(name))]


def classify(name, category):
    """(type, rule). Type None means the record is left out, and the rule says why."""
    own = BY_CATEGORY.get(category)
    named = type_by_name(name)
    if own:
        if own in named:
            return own, "category and name"
        if len(named) == 1:
            return named[0], "name, not category " + category
        other = OTHER_TRADE.search(name) and not (own in ALSO_FITS and ALSO_FITS[own].search(name))
        if other or (own in DROP and DROP[own].search(name)):
            return None, "name does not fit the category"
        if TYPES[own].get("name_needed"):
            return None, "category often wrong, name does not confirm it"
        return own, "category"
    if category in GENERIC:
        if len(named) == 1:
            return named[0], "name, category is general"
        return None, "general category, unclear name" if not named else "name fits several types"
    return None, "type not offered"


def overture(near):
    """All Overture places near the city, with licence and brand."""
    v = geo.load_overture()
    raw = gpd.read_parquet(FROZEN_RAW / "overture_places.parquet", columns=["id", "geometry", "brand", "sources"])
    v["brand"] = [b["names"]["primary"] if b and b.get("names") else None for b in raw.brand]
    v["dataset"] = [s[0]["dataset"] for s in raw.sources]
    v["licence"] = [LICENCE[s[0]["license"].lower()] for s in raw.sources]
    v = v[v.within(near)].copy()
    v["category"] = v.category.fillna("")
    v["stack"] = v.groupby([v.geometry.x.round(1), v.geometry.y.round(1)]).sid.transform("size")
    return v


def overture_rows(v, taken, least, dropped):
    rows = []
    for r in v[~v.sid.isin(taken)].itertuples():
        if r.confidence < least:
            why = "confidence too low"
        elif r.operating_status in ("closed", "permanently_closed", "temporarily_closed"):
            why = "closed"
        elif not isinstance(r.name, str):
            why = "no name"
        elif r.stack >= RULES["placeholder_stack"]:
            why = "point shared by ten or more places"
        elif NOT_A_PLACE.search(r.name):
            why = "online page or advert"
        else:
            kind, why = classify(r.name, r.category)
            if kind:
                rows.append((r.sid, kind, r.name, None, why, "listed", 2, r.confidence, r.brand, None,
                             "Overture Maps (" + r.dataset + ")", r.licence, False, r.geometry))
                continue
        dropped.append((r.sid, r.name, r.category, why))
    return rows


def frozen_rows(v, near):
    """The frozen places, exactly as published. Returns rows and the Overture ids they use."""
    b = pd.read_csv(FROZEN / "final" / "businesses.csv")
    look = v.drop_duplicates("sid").set_index("sid")
    rows, taken = [], set(b.id)
    pts = gpd.GeoSeries(gpd.points_from_xy(b.lon, b.lat), crs=LL).to_crs(UTM)
    for r, p in zip(b.itertuples(), pts):
        o = look.loc[r.id]
        rows.append((r.id, r.business, r.name, None, "frozen release", "listed", 0, r.confidence, o.brand, None,
                     "Overture Maps (" + o.dataset + ")", o.licence, True, p))
    f = pd.read_csv(FROZEN / "final" / "facilities.csv")
    pts = gpd.GeoSeries(gpd.points_from_xy(f.lon, f.lat), crs=LL).to_crs(UTM)
    label = {"osm": ("OpenStreetMap", "ODbL-1.0"), "official": ("Open Development Cambodia", "CC-BY"),
             "overture": None}
    for r, p in zip(f.itertuples(), pts):
        ids = r.source_ids.split(";")
        taken.update(i for i in ids if i.startswith("overture:"))
        if not r.counts_for_coverage:
            continue
        got = set()
        for i in ids:
            if i.startswith("overture:"):
                got.add(("Overture Maps (" + look.loc[i].dataset + ")", look.loc[i].licence))
            elif "insured" in i:
                got.add(("Open Development Cambodia", "CC-BY-SA-4.0"))
            else:
                got.add(label[i.split(":")[0]])
        rows.append((r.source_ids, FACILITIES[r.type], r.name if isinstance(r.name, str) else None, None,
                     "frozen release: " + r.type, "listed" if r.location == "listed" else "mapped", 0, r.confidence, None,
                     None, ";".join(sorted({g[0] for g in got})), ";".join(sorted({g[1] for g in got})), True, p))
    return rows, taken


def osm_rows(near, dropped):
    rows, seen = [], set()

    def add(sid, kind, name, name_en, hours, geom, source="OpenStreetMap"):
        if sid in seen:
            return
        seen.add(sid)
        rows.append((sid, kind, name, name_en if name_en != name else None, "map tag", "mapped", 1, np.nan, None, hours,
                     source, "ODbL-1.0", False, geom.representative_point()))

    for part in ("points", "polygons"):
        z = zipfile.ZipFile(RAW / f"osm_poi_{part}.zip")
        d = gpd.read_file(z.open(next(n for n in z.namelist() if n.endswith(".geojson")))).to_crs(UTM)
        d = d[d.representative_point().within(near)]
        for r in d.itertuples():
            tags = [f"{k}={getattr(r, k)}" for k in TAGS if isinstance(getattr(r, k), str)]
            sid = f"osm:{r.osm_type}/{r.osm_id}"
            kind = next((BY_TAG[t] for t in tags if t in BY_TAG), None)
            name = geo.clean_name(r.name)
            en = geo.clean_name(getattr(r, "_2"))          # the column "name:en"
            if kind is None:
                dropped.append((sid, name, ";".join(tags), "type not offered"))
            elif name and NOT_A_PLACE.search(name):
                dropped.append((sid, name, ";".join(tags), "online page or advert"))
            else:
                hours = r.opening_hours if isinstance(r.opening_hours, str) else None
                add(sid, kind, name or en, en, hours, r.geometry)
    names = lambda n: geo.clean_name(n["primary"]) if n else None  # noqa: E731
    i = gpd.read_parquet(RAW / "overture_infrastructure.parquet").to_crs(UTM)
    i = i[(i["class"] == "bus_stop") & i.representative_point().within(near)]
    for r in i.itertuples():
        add("osm:" + r.sources[0]["record_id"].split("@")[0], "bus_stop", names(r.names), None, None, r.geometry)
    u = gpd.read_parquet(RAW / "overture_land_use.parquet").to_crs(UTM)
    u = u[u.representative_point().within(near)]
    for cls, kind in (("park", "park"), ("playground", "park"), ("pitch", "sports_ground"), ("stadium", "sports_ground"),
                      ("golf_course", "sports_ground")):
        for r in u[u["class"] == cls].itertuples():
            add("osm:" + r.sources[0]["record_id"].split("@")[0], kind, names(r.names), None, None, r.geometry)
    return rows


def official_rows(near):
    rows = []
    en, km = (pd.read_csv(RAW / f"odc_bus_stops_{x}.csv") for x in ("en", "km"))
    khmer = dict(zip(km.map_id, km.name))
    xy = geo.ewkb_xy(en.the_geom)
    for r, p in zip(en.itertuples(), gpd.points_from_xy(xy[:, 0], xy[:, 1])):
        if p.within(near):
            rows.append((f"odc:bus_stop/{r._1}", "bus_stop", geo.clean_name(khmer.get(r.map_id)) or geo.clean_name(r.name),
                         geo.clean_name(r.name), "official list", "official list", 0, np.nan, None, None,
                         "Open Development Cambodia", "CC-BY", False, p))
    d = gpd.read_file(RAW / "odc_post_offices.geojson").to_crs(UTM)
    for i, r in enumerate(d[d.language == "English"].itertuples()):
        p = r.geometry.representative_point()
        if p.within(near):
            rows.append((f"odc:post_office/{i}", "post_office", geo.clean_name(r.name), None, "official list", "official list",
                         0, np.nan, None, geo.clean_name(r.working_ho), "Open Development Cambodia", "CC-BY-3.0-IGO",
                         False, p))
    return rows


core = functools.cache(clean.core)


@functools.cache
def digits(name):
    return re.findall(r"\d+", name)


@functools.cache
def plain(name):
    return " ".join(re.sub(r"[^\w\s\u1780-\u17d3]", " ", name.lower()).split())


def same_place(a, b, metres):
    """Whether two records describe one place. a and b are rows of the table."""
    if a.type != b.type and (a.type in APART or b.type in APART):
        return False
    names = [[n for n in (r.name, r.name_en) if isinstance(n, str)] for r in (a, b)]
    if a.type != b.type:
        return any(len(plain(x)) >= 5 and plain(x) == plain(y) for x in names[0] for y in names[1])
    if a.type == "bus_stop" and metres > RULES["same_place_m"]:
        return False                                    # the stop across the road has the same name
    if not names[0] or not names[1]:
        return metres <= RULES["unnamed_twin_m"] and a.source != b.source
    for x in names[0]:
        for y in names[1]:
            if core(x) == core(y):
                return True
            if metres <= RULES["same_place_m"] and digits(x) == digits(y) \
                    and fuzz.token_sort_ratio(core(x), core(y)) >= RULES["name_similarity"]:
                return True
    return False


def merge(d):
    """Group number per row. A group holds one frozen place at most, and never two separately mapped OSM places."""
    xy = np.c_[d.geometry.x, d.geometry.y]
    pairs = cKDTree(xy).query_pairs(RULES["same_name_m"], output_type="ndarray")
    gap = np.hypot(*(xy[pairs[:, 0]] - xy[pairs[:, 1]]).T)
    rows = list(d.itertuples())
    members = {i: [i] for i in range(len(rows))}
    group = list(range(len(rows)))
    osm = [r.sid.startswith("osm:") for r in rows]
    for k in np.lexsort((pairs[:, 1], pairs[:, 0], gap.round(3))):
        i, j = pairs[k]
        gi, gj = group[i], group[j]
        if gi == gj or not same_place(rows[i], rows[j], gap[k]):
            continue
        both = members[gi] + members[gj]
        if sum(rows[m].frozen for m in both) > 1:
            continue
        mapped = [m for m in both if osm[m]]
        if len(mapped) > 1 and max(np.hypot(*(xy[a] - xy[b])) for a in mapped for b in mapped) > 20:
            continue
        for m in members[gj]:
            group[m] = gi
        members[gi] = both
        del members[gj]
    return group


def first(values):
    return next((v for v in values if isinstance(v, str) and v), None)


def joined(rows, field):
    return ";".join(sorted({x for r in rows for x in getattr(r, field).split(";")}))


def collapse(d):
    """One row per group. The best record gives the position and type: frozen, then official or mapped, then listed."""
    groups = {}
    for r in d.itertuples():
        groups.setdefault(r.group, []).append(r)
    out = []
    for g in groups.values():
        g.sort(key=lambda r: (r.rank, -(r.confidence if r.confidence == r.confidence else 0), r.sid))
        best, ids, name = g[0], joined(g, "sid"), first(r.name for r in g)
        sure = [r.confidence for r in g if r.confidence == r.confidence]
        out.append(dict(
            id="p-" + hashlib.sha1((best.type + ids).encode()).hexdigest()[:12], type=best.type, name=name,
            name_en=first(r.name_en for r in g if r.name_en != name), location=best.location,
            confidence=round(max(sure), 3) if sure else None, rule=best.rule, brand=first(r.brand for r in g),
            opening_hours=first(r.opening_hours for r in g), frozen=best.frozen, records=ids.count(";") + 1,
            sources=joined(g, "source"), licences=joined(g, "licence"), source_ids=ids, geometry=best.geometry))
    return gpd.GeoDataFrame(out, geometry="geometry", crs=UTM)


def locate(f, city):
    f["in_city"] = f.within(city)
    ll = f.geometry.to_crs(LL)
    f["lat"], f["lon"] = ll.y.round(6), ll.x.round(6)
    f["hex_id"] = [h3.latlng_to_cell(a, b, CFG["h3_resolution"]) for a, b in zip(f.lat, f.lon)]
    s = gpd.read_file(ROOT.parent / "clean" / "sangkats.geojson").to_crs(UTM)[["sangkat_id", "geometry"]]
    j = gpd.sjoin_nearest(f[["geometry"]], s, max_distance=300)
    f["sangkat_id"] = j[~j.index.duplicated()].sangkat_id.reindex(f.index)
    f.loc[~f.in_city, "sangkat_id"] = None
    info = {x["sangkat_id"]: x for x in json.loads((ROOT.parent / "clean" / "sangkats.json").read_text())["sangkats"]}
    f["sangkat"] = [info[x]["name"] if isinstance(x, str) else None for x in f.sangkat_id]
    f["khan"] = [info[x]["khan"] if isinstance(x, str) else None for x in f.sangkat_id]
    return f


def gather(least=None):
    """Every classified record before merging, and the records left out."""
    city, _ = geo.osm_boundaries()
    near = city.buffer(CFG["context_buffer_m"])
    v = overture(near)
    dropped = []
    kept, taken = frozen_rows(v, near)
    rows = kept + official_rows(near) + osm_rows(near, dropped) + overture_rows(
        v, taken, RULES["min_overture_confidence"] if least is None else least, dropped)
    return city, point_frame(rows), dropped


def places(least=None):
    city, d, dropped = gather(least)
    d["group"] = merge(d)
    f = locate(collapse(d), city)
    f["order"] = f["type"].map({k: i for i, k in enumerate(TYPES)})
    return f.sort_values(["order", "id"]).reset_index(drop=True), d, dropped


OUT = ["id", "type", "name", "name_en", "lat", "lon", "in_city", "hex_id", "sangkat_id", "sangkat", "khan", "location",
       "confidence", "rule", "brand", "opening_hours", "frozen", "records", "sources", "licences", "source_ids"]


def write_sources():
    raw = {}
    frozen = json.loads((FROZEN / "raw" / "inventory.json").read_text())
    for file in ("overture_places.parquet", "overture_boundaries.parquet", "osm_health_points.zip",
                 "osm_health_polygons.zip", "osm_education_points.zip", "osm_education_polygons.zip",
                 "odc_health_centres_2010.csv", "odc_lycees_2012.csv", "odc_nssf_2019.csv", "worldpop_total_2025.tif"):
        raw[file] = frozen[file]
    raw.update(json.loads((RAW / "inventory.json").read_text()))
    keep = ("name", "url", "licence", "version", "source_last_modified", "downloaded_at", "sha256")
    write_json(ROOT / "final" / "sources.json", [{"file": f, **{k: r.get(k) for k in keep}} for f, r in raw.items()], indent=2)


def main():
    f, d, dropped = places()
    for folder in ("final", "reports"):
        (ROOT / folder).mkdir(exist_ok=True)
    f[OUT].to_csv(ROOT / "final" / "places.csv", index=False)
    write_sources()
    out = pd.DataFrame(dropped, columns=["source_id", "name", "category", "reason"])
    unclear = out[out.reason.isin(["name fits several types", "name does not fit the category",
                                   "category often wrong, name does not confirm it"])]
    unclear.sort_values(["reason", "category", "source_id"]).to_csv(ROOT / "reports" / "unclear_records.csv", index=False)
    moved = d[d.rule.str.startswith("name, not category")]
    moved[["sid", "name", "type", "rule"]].sort_values(["type", "sid"]).to_csv(ROOT / "reports" / "type_changed_by_name.csv", index=False)
    c = f[f.in_city]
    write_json(ROOT / "reports" / "clean.json", {
        "records_read": len(d) + len(out), "records_left_out": dict(Counter(out.reason).most_common()),
        "records_kept": len(d), "merged_into_another_record": len(d) - len(f), "places": len(f), "places_in_city": len(c),
        "in_city_by_source": dict(Counter(c.sources).most_common()),
        "in_city_from_more_than_one_source": int(c.sources.str.contains(";").sum()),
        "in_city_without_name": int(c.name.isna().sum()),
        "in_city_by_type": {k: int((c["type"] == k).sum()) for k in TYPES}}, indent=2)
    print((ROOT / "reports" / "clean.json").read_text())


if __name__ == "__main__":
    main()
