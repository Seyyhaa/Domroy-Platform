"""Build the clean Domroy data files from data/raw/.

Inputs (see data/README.md for how to get them):
    data/raw/overture/*.parquet          fetch_overture.py   (required)
    data/raw/population/                 fetch_population.py (HRSL; WorldPop preferred with --worldpop)
    data/raw/osm/overpass_facilities.json fetch_osm.py        (optional)
    data/raw/odc/communes.geojson        fetch_odc.py        (optional, else Khan fallback)
    data/raw/land_price/land_price_bands.csv manual           (optional, else distance proxy)

Outputs (data/clean/ by default, or --out DIR):
    facilities.csv, hexes.json, hexes.geojson, sangkats.json, sangkats.geojson, build_report.json

The build is deterministic: the same raw files always give byte-identical outputs.

    python data/scripts/build.py [--out DIR]
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import geopandas as gpd
import h3
import numpy as np
import pandas as pd
import rasterio
import rasterio.windows
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, mapping

import config

REPORT: dict = {}


# ---------------------------------------------------------------- helpers

def primary_name(names) -> str:
    if names is None or not isinstance(names, dict):
        return ""
    return clean_text(names.get("primary") or "")


def english_name(names) -> str:
    if names is None or not isinstance(names, dict):
        return ""
    common = names.get("common")
    if common is None:
        return ""
    lookup = dict(common) if not isinstance(common, dict) else common
    return clean_text(lookup.get("en") or "")


def clean_text(text: str) -> str:
    text = unicodedata.normalize("NFC", str(text)).replace("\u200b", "")
    return re.sub(r"\s+", " ", text).strip()


def norm_for_match(text: str) -> str:
    text = clean_text(text).lower()
    return re.sub(r"[^\w\u1780-\u17ff]+", " ", text).strip()


def slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "unknown"


def short_hash(text: str) -> str:
    return hashlib.sha1(text.encode()).hexdigest()[:10]


def r(value: float, digits: int) -> float:
    return float(round(float(value), digits))


def read_overture(name: str) -> gpd.GeoDataFrame:
    gdf = gpd.read_parquet(config.RAW / "overture" / f"{name}.parquet")
    return gdf.set_crs(config.CRS_STORE, allow_override=True)  # Overture stores OGC:CRS84 = WGS84 lon/lat


def read_json(path: Path) -> dict:
    return json.loads(path.read_text()) if path.exists() else {}


# ---------------------------------------------------------------- boundaries

def load_boundary() -> gpd.GeoDataFrame:
    div = read_overture("division_area")
    rec = div["sources"].map(lambda s: str(s[0]["record_id"]) if s is not None and len(s) else "")
    pp = div[(div["subtype"] == "region") & rec.str.startswith(config.PHNOM_PENH_OSM_RELATION + "@")]
    if pp.empty:
        raise SystemExit("Phnom Penh boundary not found in division_area.parquet")
    geom = pp.geometry.union_all()
    gdf = gpd.GeoDataFrame({"name": ["Phnom Penh"]}, geometry=[geom], crs=config.CRS_STORE)
    REPORT["boundary_area_km2"] = r(gdf.to_crs(config.CRS_METRIC).area.iloc[0] / 1e6, 1)
    return gdf


def pick_column(df: pd.DataFrame, candidates: list[str]) -> str | None:
    lower = {c.lower(): c for c in df.columns}
    for cand in candidates:
        if cand.lower() in lower:
            return lower[cand.lower()]
    return None


KHMER_ORDINAL = {"១": "Muoy", "២": "Pir", "៣": "Bei", "៤": "Buon", "៥": "Pram", "៦": "Prammuoy",
                 "៧": "Prampir", "៨": "Prambei", "៩": "Prambuon"}


def fix_truncated_name(name: str, name_km: str) -> str:
    """ODC cuts some English names to 20 characters with '*' (e.g. 'Boeng Keng Kang Ti *').
    Rebuild the number word from the Khmer name ('បឹងកេងកងទី ១' -> 'Boeng Keng Kang Ti Muoy')."""
    if not name.endswith("*"):
        return name
    m = re.match(r"^(.*?\b(?:Ti|Lekh))\b", name)
    digit = re.search(r"([១-៩])\s*$", name_km)
    if not m or not digit:
        return name.rstrip("* ")
    REPORT["sangkat_names_repaired"] = REPORT.get("sangkat_names_repaired", 0) + 1
    return f"{m.group(1)} {KHMER_ORDINAL[digit.group(1)]}"


def load_admin_units(boundary: gpd.GeoDataFrame) -> tuple[gpd.GeoDataFrame, str, str]:
    """Return (units, level, source). Units have sangkat_id, name, name_km, khan, geometry."""
    pp_geom = boundary.geometry.iloc[0]
    communes = config.RAW / "odc" / "communes.geojson"
    if communes.exists():
        src = gpd.read_file(communes)  # ODC serves UTM 48N; the file says so in its "crs" member
        src = src.set_crs(config.CRS_STORE) if src.crs is None else src.to_crs(config.CRS_STORE)
        name_col = pick_column(src, ["com_en", "comm_name", "commune", "name_en", "name"])
        km_col = pick_column(src, ["com_kh", "commune_k", "khmer", "name_km"])
        code_col = pick_column(src, ["com_code", "comm_code", "ccode", "code"])
        prov_col = pick_column(src, ["pro_code", "pcode"])
        dis_col = pick_column(src, ["dis_code", "dcode"])
        if name_col is None or code_col is None:
            raise SystemExit(f"communes.geojson: name/code columns not found in {list(src.columns)}")
        if prov_col is not None:
            src = src[src[prov_col].astype(int) == 12]  # 12 = Phnom Penh province code
        src = src[src.intersects(pp_geom)].copy()
        codes = src[code_col].astype(int).astype(str).str.zfill(6)
        names = [fix_truncated_name(clean_text(n), clean_text(k) if km_col else "")
                 for n, k in zip(src[name_col], src[km_col] if km_col else [""] * len(src))]
        units = gpd.GeoDataFrame({
            "name": names,
            "name_km": (src[km_col].map(clean_text) if km_col else pd.Series("", index=src.index)).to_numpy(),
            "khan": "",
            "code": codes.to_numpy(),
        }, geometry=src.geometry.intersection(pp_geom).to_numpy(), crs=config.CRS_STORE)
        # Khan by location (ODC's district layer has inconsistent codes): the geoBoundaries
        # Khan polygon that contains a point inside the Sangkat.
        div = read_overture("division_area")
        div = div[div["subtype"] == "county"]
        khan_poly = gpd.GeoDataFrame({"khan": div["names"].map(lambda n: english_name(n) or primary_name(n))},
                                     geometry=div.geometry, crs=config.CRS_STORE)
        pts = gpd.GeoDataFrame({"code": units["code"]}, geometry=units.geometry.representative_point(),
                               crs=config.CRS_STORE)
        hit = gpd.sjoin(pts, khan_poly, predicate="within", how="left").drop_duplicates("code")
        units["khan"] = units["code"].map(dict(zip(hit["code"], hit["khan"]))).fillna("")
        units["sangkat_id"] = "sk-" + units["code"]
        level = "sangkat"
        source = "Open Development Cambodia, commune boundaries 2015 (layer VI_com_2015)"
    else:
        div = read_overture("division_area")
        div = div[(div["subtype"] == "county") & div.intersects(pp_geom)].copy()
        clipped = div.geometry.intersection(pp_geom)
        share = clipped.to_crs(config.CRS_METRIC).area / div.geometry.to_crs(config.CRS_METRIC).area
        keep = share > 0.2  # drop Kandal districts that only touch the edge
        div, clipped = div[keep], clipped[keep]
        units = gpd.GeoDataFrame({
            "name": div["names"].map(lambda n: english_name(n) or primary_name(n)),
            "name_km": "",
            "khan": div["names"].map(lambda n: english_name(n) or primary_name(n)),
            "code": "",
        }, geometry=clipped, crs=config.CRS_STORE)
        units["sangkat_id"] = units["name"].map(lambda n: f"khan-{slug(n)}")
        level = "khan"
        source = "geoBoundaries ADM2 via Overture Maps divisions (Khan level; Sangkat file not supplied)"
    units = units[~units.geometry.is_empty].drop_duplicates("sangkat_id").sort_values("sangkat_id")
    REPORT["admin_units"] = {"level": level, "count": int(len(units)), "source": source}
    return units.reset_index(drop=True), level, source


# ---------------------------------------------------------------- facilities

def classify_place(tax, name: str) -> str | None:
    if tax is None or not isinstance(tax, dict):
        return None
    primary = tax.get("primary")
    if primary in config.PLACE_TYPE_MAP:
        return config.PLACE_TYPE_MAP[primary]
    if primary in config.GENERIC_NAME_RULES:
        low = name.lower()
        for pattern, ftype in config.GENERIC_NAME_RULES[primary]:
            if re.search(pattern, low):
                return ftype
    return None


def load_places() -> gpd.GeoDataFrame:
    gdf = read_overture("place")
    names = gdf["names"].map(primary_name)
    ftype = [classify_place(t, n) for t, n in zip(gdf["taxonomy"], names)]
    gdf = gdf.assign(name=names, type=ftype)
    REPORT["facility_filter"] = {"overture_matching_category": int(gdf["type"].notna().sum())}
    excluded = gdf["type"].notna() & gdf["name"].str.contains(config.EXCLUDE_NAME_PATTERN, case=False, regex=True)
    REPORT["facility_filter"]["overture_dropped_out_of_scope_name"] = int(excluded.sum())
    gdf.loc[excluded, "type"] = None
    low_conf = gdf["type"].notna() & (gdf["confidence"].fillna(0) < config.PLACE_MIN_CONFIDENCE)
    REPORT["facility_filter"]["overture_dropped_low_confidence"] = int(low_conf.sum())
    gdf = gdf[gdf["type"].notna() & ~low_conf]
    return gpd.GeoDataFrame({
        "record_id": "overture:" + gdf["id"],
        "name": gdf["name"],
        "type": gdf["type"],
        "source": "overture_places",
        "status": gdf["operating_status"].fillna("unknown"),
    }, geometry=gdf.geometry, crs=config.CRS_STORE)


def load_context_places(boundary: gpd.GeoDataFrame, units: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Every Overture place in Phnom Penh (food, shops, banks, transport, ...), as a context
    layer. Never used in the gap scores. Places that are scored facilities carry facility_id."""
    gdf = read_overture("place")
    gdf = gdf[gdf["confidence"].fillna(0) >= config.PLACE_MIN_CONFIDENCE]
    gdf = gdf[gdf.within(boundary.geometry.iloc[0])].copy()

    def top(t):
        h = t.get("hierarchy") if isinstance(t, dict) else None
        return h[0] if h is not None and len(h) else "other"

    def category(row):
        if isinstance(row.basic_category, str) and row.basic_category:
            return row.basic_category
        t = row.taxonomy
        return (t.get("primary") if isinstance(t, dict) else None) or "unknown"

    def filled(x) -> bool:
        return x is not None and not isinstance(x, float) and len(x) > 0

    def brand_name(b) -> str:
        names = b.get("names") if isinstance(b, dict) else None
        return clean_text(names.get("primary") or "") if isinstance(names, dict) else ""

    names = gdf["names"].map(primary_name)
    brands = gdf["brand"].map(brand_name)
    # Chain size: how many places in the city share the same brand (or, without a brand,
    # the same normalised name). 1 = independent. Derived only from the listed places.
    chain_key = [norm_for_match(b) or norm_for_match(n) for b, n in zip(brands, names)]
    key_counts = pd.Series(chain_key).value_counts()
    chain_size = [int(key_counts[k]) if k else 1 for k in chain_key]

    record = "overture:" + gdf["id"]
    out = gpd.GeoDataFrame({
        "place_id": record.map(lambda r: "p-" + short_hash(r)),
        "name": names,
        "group": gdf["taxonomy"].map(top),
        "category": [category(r) for r in gdf.itertuples(index=False)],
        "type": gdf["taxonomy"].map(lambda t: (t.get("primary") if isinstance(t, dict) else None) or "unknown"),
        "facility_id": record.map(MEMBER_OF).fillna(""),
        "confidence": gdf["confidence"].round(3),
        "brand": brands,
        "chain_size": chain_size,
        "has_website": gdf["websites"].map(filled),
        "has_phone": gdf["phones"].map(filled),
        "has_social": gdf["socials"].map(filled),
    }, geometry=gdf.geometry, crs=config.CRS_STORE)
    out["sangkat_id"] = out["place_id"].map(assign_units(out, units, "place_id"))
    out["lat"] = out.geometry.y.round(6)
    out["lon"] = out.geometry.x.round(6)
    out = out.sort_values("place_id").reset_index(drop=True)
    REPORT["context_places"] = {
        "count": int(len(out)),
        "linked_to_facilities": int((out["facility_id"] != "").sum()),
        "by_group": {k: int(v) for k, v in out["group"].value_counts().sort_index().items()},
        "type_count": int(out["type"].nunique()),
        "field_fill_pct": {
            "brand": r(100 * (out["brand"] != "").mean(), 1),
            "chain_size_gt_1": r(100 * (out["chain_size"] > 1).mean(), 1),
            "has_website": r(100 * out["has_website"].mean(), 1),
            "has_phone": r(100 * out["has_phone"].mean(), 1),
            "has_social": r(100 * out["has_social"].mean(), 1),
            "operating_status": r(100 * gdf["operating_status"].notna().mean(), 1),
        },
        "top_types": {k: int(v) for k, v in out["type"].value_counts().head(30).items()},
    }
    return out


def load_landuse() -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    """OSM school/hospital land-use polygons (published in the Overture base theme)."""
    gdf = read_overture("land_use")
    gdf = gdf[gdf["class"].isin(config.LANDUSE_TYPE_MAP)].copy()
    gdf["type"] = gdf["class"].map(config.LANDUSE_TYPE_MAP)
    gdf["record_id"] = gdf["sources"].map(
        lambda s: "osm:" + str(s[0]["record_id"]).split("@")[0] if s is not None and len(s) else "")
    gdf.loc[gdf["record_id"] == "", "record_id"] = "overture:" + gdf["id"]
    polys = gpd.GeoDataFrame({"record_id": gdf["record_id"], "type": gdf["type"]},
                             geometry=gdf.geometry, crs=config.CRS_STORE)
    centroids = gdf.geometry.to_crs(config.CRS_METRIC).centroid.to_crs(config.CRS_STORE)
    points = gpd.GeoDataFrame({
        "record_id": gdf["record_id"],
        "name": gdf["names"].map(primary_name),
        "type": gdf["type"],
        "source": "osm_landuse",
        "status": "unknown",
    }, geometry=centroids, crs=config.CRS_STORE)
    return points, polys


def load_osm_overpass() -> gpd.GeoDataFrame | None:
    path = config.RAW / "osm" / "overpass_facilities.json"
    if not path.exists():
        return None
    rows = []
    for el in json.loads(path.read_text()).get("elements", []):
        tags = el.get("tags", {})
        ftype = config.OSM_AMENITY_MAP.get(tags.get("amenity", ""))
        if ftype is None:
            ftype = {"hospital": "hospital", "clinic": "clinic", "doctor": "clinic",
                     "pharmacy": "pharmacy"}.get(tags.get("healthcare", ""))
        lat = el.get("lat", el.get("center", {}).get("lat"))
        lon = el.get("lon", el.get("center", {}).get("lon"))
        if ftype is None or lat is None or lon is None:
            continue
        status = "closed" if any(k.startswith(("disused:", "abandoned:")) for k in tags) else "unknown"
        rows.append({"record_id": f"osm:{el['type'][0]}{el['id']}",
                     "name": clean_text(tags.get("name:en") or tags.get("name") or ""),
                     "type": ftype, "source": "osm", "status": status, "lon": lon, "lat": lat})
    if not rows:
        return None
    df = pd.DataFrame(rows)
    return gpd.GeoDataFrame(df.drop(columns=["lon", "lat"]),
                            geometry=gpd.points_from_xy(df["lon"], df["lat"]), crs=config.CRS_STORE)


MEMBER_OF: dict[str, str] = {}  # every source record id -> facility_id it was merged into

SOURCE_PRIORITY = {"osm": 0, "osm_landuse": 1, "overture_places": 2}


def dedupe(fac: gpd.GeoDataFrame, polys: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    fac = fac.sort_values("record_id").reset_index(drop=True)
    fac["vertical"] = fac["type"].map(config.VERTICAL)
    metric = fac.geometry.to_crs(config.CRS_METRIC)
    xy = np.column_stack([metric.x, metric.y])
    parent = list(range(len(fac)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)

    norm = fac["name"].map(norm_for_match).tolist()
    pairs_near = 0
    for i, j in sorted(cKDTree(xy).query_pairs(config.DEDUPE_DISTANCE_M)):
        if fac.at[i, "vertical"] != fac.at[j, "vertical"]:
            continue
        a, b = norm[i], norm[j]
        if not a or not b or SequenceMatcher(None, a, b).ratio() >= config.DEDUPE_NAME_SIMILARITY:
            union(i, j)
            pairs_near += 1

    # A point inside an OSM school/hospital polygon of the same type is the same facility.
    poly_ids = dict(zip(fac["record_id"], fac.index))
    joined = gpd.sjoin(fac[["type", "geometry"]], polys, predicate="within", how="inner")
    pairs_poly = 0
    for idx, row in joined.iterrows():
        if row["type_left"] == row["type_right"] and row["record_id"] in poly_ids:
            j = poly_ids[row["record_id"]]
            if j != idx:
                union(idx, j)
                pairs_poly += 1

    fac["group"] = [find(i) for i in range(len(fac))]
    fac["prio"] = fac["source"].map(SOURCE_PRIORITY)
    fac["has_name"] = fac["name"] != ""
    fac = fac.sort_values(["group", "has_name", "prio", "record_id"], ascending=[True, False, True, True])
    sources = fac.groupby("group")["source"].agg(lambda s: ";".join(sorted(set(s))))
    status = fac.groupby("group")["status"].agg(
        lambda s: "open" if "open" in set(s) else ("closed" if "closed" in set(s) else "unknown"))
    keep = fac.drop_duplicates("group").copy()
    rep = dict(zip(keep["group"], keep["record_id"]))
    MEMBER_OF.update({rid: "f-" + short_hash(rep[g]) for rid, g in zip(fac["record_id"], fac["group"])})
    keep["source"] = keep["group"].map(sources)
    keep["status"] = keep["group"].map(status)
    REPORT["dedupe"] = {"input_points": int(len(fac)), "output_points": int(len(keep)),
                        "merged_by_distance_and_name": pairs_near, "merged_by_polygon": pairs_poly}
    return keep.drop(columns=["group", "prio", "has_name"]).reset_index(drop=True)


def load_facilities(boundary: gpd.GeoDataFrame, units: gpd.GeoDataFrame):
    places = load_places()
    lu_points, lu_polys = load_landuse()
    parts = [places, lu_points]
    osm = load_osm_overpass()
    REPORT["sources_used"] = {"overture_places": True, "osm_landuse": True, "osm_overpass": osm is not None}
    if osm is not None:
        parts.append(osm)
    fac = gpd.GeoDataFrame(pd.concat(parts, ignore_index=True), crs=config.CRS_STORE)
    pp_metric = boundary.to_crs(config.CRS_METRIC).geometry.iloc[0]
    context_area = gpd.GeoSeries([pp_metric.buffer(config.CONTEXT_BUFFER_M)], crs=config.CRS_METRIC)
    context_area = context_area.to_crs(config.CRS_STORE).iloc[0]
    REPORT["facility_filter"]["outside_window_dropped"] = int((~fac.within(context_area)).sum())
    fac = fac[fac.within(context_area)]
    fac = dedupe(fac, lu_polys)
    fac["facility_id"] = fac["record_id"].map(lambda rid: "f-" + short_hash(rid))
    fac["inside"] = fac.within(boundary.geometry.iloc[0])
    joined = gpd.sjoin(fac[["facility_id", "geometry"]], units[["sangkat_id", "geometry"]],
                       predicate="within", how="left").drop_duplicates("facility_id")
    fac["sangkat_id"] = fac["facility_id"].map(dict(zip(joined["facility_id"], joined["sangkat_id"])))
    fac["lat"] = fac.geometry.y.round(6)
    fac["lon"] = fac.geometry.x.round(6)
    fac = fac.sort_values("facility_id").reset_index(drop=True)
    inside = fac[fac["inside"]].copy()
    # Points inside the city but in a sliver no admin unit covers: give them the nearest unit.
    missing = inside["sangkat_id"].isna()
    if missing.any():
        nearest = gpd.sjoin_nearest(inside[missing][["facility_id", "geometry"]].to_crs(config.CRS_METRIC),
                                    units[["sangkat_id", "geometry"]].to_crs(config.CRS_METRIC))
        inside.loc[missing, "sangkat_id"] = inside.loc[missing, "facility_id"].map(
            dict(zip(nearest["facility_id"], nearest["sangkat_id"])))
    REPORT["facilities"] = {
        "inside_phnom_penh": int(len(inside)),
        "context_ring_only": int((~fac["inside"]).sum()),
        "by_type": {k: int(v) for k, v in inside["type"].value_counts().sort_index().items()},
        "by_source": {k: int(v) for k, v in inside["source"].value_counts().sort_index().items()},
        "with_name_pct": r(100 * (inside["name"] != "").mean(), 1),
        "status": {k: int(v) for k, v in inside["status"].value_counts().sort_index().items()},
    }
    return inside, fac


# ---------------------------------------------------------------- hexes

def build_hex_grid(boundary: gpd.GeoDataFrame) -> pd.DataFrame:
    cells = sorted(h3.geo_to_cells(boundary.geometry.iloc[0], config.H3_RES))
    lat_lon = [h3.cell_to_latlng(c) for c in cells]
    return pd.DataFrame({"hex_id": cells, "lat": [p[0] for p in lat_lon], "lon": [p[1] for p in lat_lon]})


def hex_polygons(cells) -> gpd.GeoSeries:
    polys = [Polygon([(lng, lat) for lat, lng in h3.cell_to_boundary(c)]) for c in cells]
    return gpd.GeoSeries(polys, crs=config.CRS_STORE)


def population_raster() -> tuple[Path, str]:
    worldpop = sorted((config.RAW / "population" / "worldpop").glob("*.tif"))
    if worldpop:
        return worldpop[0], "WorldPop Cambodia 2025, 100 m, constrained (R2025A)"
    hrsl = config.RAW / "population" / "hrsl_phnom_penh.tif"
    if not hrsl.exists():
        raise SystemExit("No population raster. Run fetch_population.py or add WorldPop (see data/README.md).")
    return hrsl, "Meta/CIESIN High Resolution Settlement Layer (HRSL)"


def hex_population(cells: list[str]) -> tuple[dict[str, float], str]:
    path, label = population_raster()
    with rasterio.open(path) as src:
        window = rasterio.windows.from_bounds(*config.BBOX, transform=src.transform)
        window = window.round_offsets().round_lengths().intersection(
            rasterio.windows.Window(0, 0, src.width, src.height))
        data = src.read(1, window=window).astype("float64")
        nodata = src.nodata
        transform = src.window_transform(window)
    valid = np.isfinite(data) & (data > 0)
    if nodata is not None and np.isfinite(nodata):
        valid &= data != nodata
    rows, cols = np.nonzero(valid)
    xs, ys = rasterio.transform.xy(transform, rows, cols, offset="center")
    wanted = set(cells)
    totals: dict[str, float] = dict.fromkeys(cells, 0.0)
    for lon, lat, val in zip(xs, ys, data[rows, cols]):
        cell = h3.latlng_to_cell(lat, lon, config.H3_RES)
        if cell in wanted:
            totals[cell] += float(val)
    REPORT["population"] = {"source": label, "raster_window_total": round(float(data[valid].sum())),
                            "inside_city_hexes_total": round(sum(totals.values()))}
    return totals, label


def unit_population(units: gpd.GeoDataFrame) -> dict[str, float]:
    """People per admin unit straight from the raster (pixel centres), so units smaller
    than one hex still get their population."""
    from rasterio.features import rasterize  # noqa: PLC0415
    path, _ = population_raster()
    with rasterio.open(path) as src:
        window = rasterio.windows.from_bounds(*config.BBOX, transform=src.transform)
        window = window.round_offsets().round_lengths().intersection(
            rasterio.windows.Window(0, 0, src.width, src.height))
        data = src.read(1, window=window).astype("float64")
        transform = src.window_transform(window)
        crs = src.crs
    shapes = zip(units.to_crs(crs).geometry, range(1, len(units) + 1))
    labels = rasterize(shapes, out_shape=data.shape, transform=transform, fill=0, dtype="int32")
    data = np.where(np.isfinite(data) & (data > 0), data, 0.0)
    sums = np.bincount(labels.ravel(), weights=data.ravel(), minlength=len(units) + 1)
    return {sid: float(sums[i + 1]) for i, sid in enumerate(units["sangkat_id"])}


def road_scores(cells: list[str]) -> dict[str, float]:
    seg = read_overture("segment")
    seg = seg[seg["class"].isin(config.ROAD_CLASS_WEIGHT)].copy()
    seg["w"] = seg["class"].map(config.ROAD_CLASS_WEIGHT)
    hexes = gpd.GeoDataFrame({"hex_id": cells}, geometry=hex_polygons(cells)).to_crs(config.CRS_METRIC)
    seg = seg.to_crs(config.CRS_METRIC)
    pieces = gpd.overlay(seg[["w", "geometry"]], hexes, how="intersection", keep_geom_type=True)
    pieces["wlen_km"] = pieces.geometry.length / 1000 * pieces["w"]
    area_km2 = dict(zip(hexes["hex_id"], hexes.area / 1e6))
    density = pieces.groupby("hex_id")["wlen_km"].sum()
    dens = {c: float(density.get(c, 0.0)) / area_km2[c] for c in cells}
    cap = float(np.percentile(list(dens.values()), config.ROAD_SCORE_CAP_PERCENTILE)) or 1.0
    REPORT["roads"] = {"segments_used": int(len(seg)), "weighted_km_per_km2_cap": r(cap, 2)}
    return {c: min(dens[c] / cap, 1.0) for c in cells}


def land_price_bands(hexdf: pd.DataFrame) -> tuple[list[str], str]:
    override = config.RAW / "land_price" / "land_price_bands.csv"
    lat0, lon0 = config.CITY_CENTRE
    dist = [haversine_km(lat0, lon0, la, lo) for la, lo in zip(hexdf["lat"], hexdf["lon"])]
    proxy = ["high" if d < config.LAND_PRICE_PROXY_KM["high"]
             else "mid" if d < config.LAND_PRICE_PROXY_KM["mid"] else "low" for d in dist]
    if override.exists():
        table = pd.read_csv(override, dtype=str)
        lookup = dict(zip(table["sangkat_id"], table["band"].str.strip().str.lower()))
        bands = [lookup.get(s, p) for s, p in zip(hexdf["sangkat_id"], proxy)]
        covered = sum(s in lookup for s in hexdf["sangkat_id"])
        method = f"land_price_bands.csv for {covered} hexes, distance proxy for the rest"
    else:
        bands = proxy
        method = ("PROXY: distance from Independence Monument (<4 km high, 4-9 km mid, >9 km low). "
                  "Not real prices; replace with data/raw/land_price/land_price_bands.csv")
    REPORT["land_price"] = {"method": method,
                            "bands": {b: bands.count(b) for b in ("low", "mid", "high")}}
    return bands, method


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(a))


def nearest_and_counts(hexdf: pd.DataFrame, fac_ctx: gpd.GeoDataFrame, vertical: str):
    pts = fac_ctx[fac_ctx["vertical"] == vertical].geometry.to_crs(config.CRS_METRIC)
    tree = cKDTree(np.column_stack([pts.x, pts.y]))
    centres = gpd.GeoSeries(gpd.points_from_xy(hexdf["lon"], hexdf["lat"]),
                            crs=config.CRS_STORE).to_crs(config.CRS_METRIC)
    xy = np.column_stack([centres.x, centres.y])
    dist, _ = tree.query(xy)
    counts = [len(c) for c in tree.query_ball_point(xy, 1000.0)]
    return dist / 1000.0, counts


def gap_scores(hexdf: pd.DataFrame, cfg: dict) -> None:
    w = cfg["weights"]
    pop = dict(zip(hexdf["hex_id"], hexdf["population"]))
    k = cfg["demand_ring_k"]
    demand_raw = np.array([sum(pop.get(n, 0.0) for n in h3.grid_disk(c, k)) for c in hexdf["hex_id"]])
    lo, hi = demand_raw.min(), demand_raw.max()
    demand = (demand_raw - lo) / (hi - lo) if hi > lo else np.zeros_like(demand_raw)
    access = hexdf["road_score"].to_numpy()
    afford = hexdf["land_price_band"].map(cfg["affordability"]).to_numpy()
    cap = cfg["distance_cap_km"]
    for vertical in ("clinic", "school"):
        dgap = np.minimum(hexdf[f"nearest_{vertical}_km"].to_numpy(), cap) / cap
        score = (w["demand"] * demand + w["distance_gap"] * dgap + w["access"] * access
                 + w["affordability"] * afford)
        hexdf[f"gap_score_{vertical}"] = score


def assign_units(points: gpd.GeoDataFrame, units: gpd.GeoDataFrame, key: str) -> dict:
    joined = gpd.sjoin(points[[key, "geometry"]], units[["sangkat_id", "geometry"]],
                       predicate="within", how="left").drop_duplicates(key)
    out = dict(zip(joined[key], joined["sangkat_id"]))
    missing = [k for k, v in out.items() if not isinstance(v, str)]
    if missing:
        sub = points[points[key].isin(missing)].to_crs(config.CRS_METRIC)
        near = gpd.sjoin_nearest(sub[[key, "geometry"]], units[["sangkat_id", "geometry"]].to_crs(config.CRS_METRIC))
        out.update(dict(zip(near[key], near["sangkat_id"])))
    return out


# ---------------------------------------------------------------- outputs

HEX_FIELDS = ["hex_id", "sangkat_id", "population", "nearest_clinic_km", "nearest_school_km",
              "clinic_count_1km", "school_count_1km", "road_score", "land_price_band",
              "gap_score_clinic", "gap_score_school"]


def hex_records(hexdf: pd.DataFrame) -> list[dict]:
    recs = []
    for row in hexdf.itertuples(index=False):
        recs.append({
            "hex_id": row.hex_id,
            "sangkat_id": row.sangkat_id,
            "population": int(round(row.population)),
            "nearest_clinic_km": r(row.nearest_clinic_km, 3),
            "nearest_school_km": r(row.nearest_school_km, 3),
            "clinic_count_1km": int(row.clinic_count_1km),
            "school_count_1km": int(row.school_count_1km),
            "road_score": r(row.road_score, 4),
            "land_price_band": row.land_price_band,
            "gap_score_clinic": r(row.gap_score_clinic, 4),
            "gap_score_school": r(row.gap_score_school, 4),
        })
    return recs


def csv_value(v):
    if isinstance(v, (bool, np.bool_)):
        return "true" if v else "false"
    if isinstance(v, (float, np.floating)):
        return f"{float(v):.6f}".rstrip("0").rstrip(".") if not float(v).is_integer() else f"{float(v):.1f}"
    return v


def write_json(path: Path, obj) -> None:
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")


def build_meta(pop_label: str, admin_level: str, admin_source: str, land_method: str) -> dict:
    ov = read_json(config.RAW / "overture" / "manifest.json")
    hr = read_json(config.RAW / "population" / "hrsl_manifest.json")
    wp = read_json(config.RAW / "population" / "worldpop" / "manifest.json")
    odc = read_json(config.RAW / "odc" / "manifest.json")
    pop_fetched = (wp if pop_label.startswith("WorldPop") else hr).get("fetched_at", "")[:10]
    osm = config.RAW / "osm" / "overpass_facilities.json"
    sources = [
        {"name": "Overture Maps Places", "release": config.OVERTURE_RELEASE,
         "licence": "CDLA-Permissive-2.0", "fetched": ov.get("fetched_at", "")[:10]},
        {"name": "OpenStreetMap land use, roads (via Overture base and transportation)",
         "release": config.OVERTURE_RELEASE, "licence": "ODbL-1.0",
         "attribution": "© OpenStreetMap contributors", "fetched": ov.get("fetched_at", "")[:10]},
        {"name": "Khan boundaries: geoBoundaries ADM2 (via Overture divisions)",
         "release": config.OVERTURE_RELEASE, "licence": "CC-BY-4.0 (geoBoundaries)"}
        if admin_level == "khan" else {"name": admin_source, "licence": "CC-BY-SA-4.0",
                                       "attribution": "Open Development Cambodia",
                                       "fetched": odc.get("fetched_at", "")[:10]},
        {"name": pop_label, "licence": "CC-BY-4.0", "fetched": pop_fetched},
    ]
    if osm.exists():
        sources.append({"name": "OpenStreetMap (Overpass export)", "licence": "ODbL-1.0",
                        "attribution": "© OpenStreetMap contributors",
                        "fetched": read_json(osm).get("_fetched_at", "")[:10]})
    return {
        "dataset": "Domroy Phnom Penh hex grid",
        "is_sample": False,
        "data_updated": ov.get("fetched_at", "")[:10],
        "hex_system": f"H3 resolution {config.H3_RES}",
        "admin_unit_level": admin_level,
        "proxy_fields": {
            "land_price_band": land_method,
            **({"sangkat_id": "Khan-level ids (khan-*) until a Sangkat boundary file is added"}
               if admin_level == "khan" else {}),
        },
        "scoring": json.loads(config.SCORING_CONFIG.read_text()),
        "sources": sources,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=config.CLEAN)
    out: Path = ap.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(config.SCORING_CONFIG.read_text())

    boundary = load_boundary()
    units, admin_level, admin_source = load_admin_units(boundary)
    fac_inside, fac_ctx = load_facilities(boundary, units)

    hexdf = build_hex_grid(boundary)
    cells = hexdf["hex_id"].tolist()
    centres = gpd.GeoDataFrame(hexdf[["hex_id"]], geometry=gpd.points_from_xy(hexdf["lon"], hexdf["lat"]),
                               crs=config.CRS_STORE)
    hexdf["sangkat_id"] = hexdf["hex_id"].map(assign_units(centres, units, "hex_id"))
    pop, pop_label = hex_population(cells)
    hexdf["population"] = hexdf["hex_id"].map(pop)
    for vertical in ("clinic", "school"):
        dist, counts = nearest_and_counts(hexdf, fac_ctx, vertical)
        hexdf[f"nearest_{vertical}_km"] = dist
        hexdf[f"{vertical}_count_1km"] = counts
    roads = road_scores(cells)
    hexdf["road_score"] = hexdf["hex_id"].map(roads)
    hexdf["land_price_band"], land_method = land_price_bands(hexdf)
    gap_scores(hexdf, cfg)

    meta = build_meta(pop_label, admin_level, admin_source, land_method)
    records = hex_records(hexdf)
    write_json(out / "hexes.json", {"meta": meta, "hexes": records})

    polys = hex_polygons(cells)
    features = []
    for rec, poly, lat, lon in zip(records, polys, hexdf["lat"], hexdf["lon"]):
        coords = [[r(x, 6), r(y, 6)] for x, y in poly.exterior.coords]
        props = {**rec, "lat": r(lat, 6), "lon": r(lon, 6)}
        features.append({"type": "Feature", "properties": props,
                         "geometry": {"type": "Polygon", "coordinates": [coords]}})
    write_json(out / "hexes.geojson", {"type": "FeatureCollection", "features": features})

    # facilities.csv
    # places.csv (context layer, all place types)
    places = load_context_places(boundary, units)
    pcols = ["place_id", "name", "type", "category", "group", "lat", "lon", "sangkat_id", "facility_id",
             "confidence", "brand", "chain_size", "has_website", "has_phone", "has_social"]
    with (out / "places.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(pcols)
        for row in places[pcols].itertuples(index=False):
            writer.writerow([csv_value(v) for v in row])
    place_counts = places.groupby(["sangkat_id", "group"]).size()

    # place_types.json: every specific type with its count; hex_place_counts.json: sparse
    # per-hex counts of every type, so any type can get a gap score later.
    cell_set = set(cells)
    places["hex_id"] = [h3.latlng_to_cell(la, lo, config.H3_RES) for la, lo in zip(places["lat"], places["lon"])]
    types = (places.groupby("type").agg(count=("place_id", "size"), group=("group", "first"),
                                        category=("category", "first"))
             .reset_index().sort_values(["count", "type"], ascending=[False, True]))
    write_json(out / "place_types.json", {
        "meta": {"source": "Overture Maps Places", "release": config.OVERTURE_RELEASE,
                 "data_updated": meta["data_updated"], "is_sample": False},
        "types": [{"type": t.type, "count": int(t.count), "group": t.group, "category": t.category}
                  for t in types.itertuples(index=False)]})
    in_grid = places[places["hex_id"].isin(cell_set)]
    by_hex: dict[str, dict[str, int]] = {}
    for (hid, typ), n in in_grid.groupby(["hex_id", "type"]).size().sort_index().items():
        by_hex.setdefault(hid, {})[typ] = int(n)
    write_json(out / "hex_place_counts.json", {
        "meta": {"hex_system": f"H3 resolution {config.H3_RES}", "data_updated": meta["data_updated"],
                 "is_sample": False, "note": "Context only; clinic/school gap scores do not use it."},
        "hexes": by_hex})
    places = places.drop(columns=["hex_id"])

    cols = ["facility_id", "name", "type", "vertical", "lat", "lon", "source", "status", "sangkat_id"]
    with (out / "facilities.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(cols)
        for row in fac_inside[cols].itertuples(index=False):
            writer.writerow([f"{v:.6f}" if isinstance(v, float) else v for v in row])

    # sangkats.json / sangkats.geojson
    units_m = units.to_crs(config.CRS_METRIC)
    hex_by_unit = hexdf.groupby("sangkat_id")
    unit_pop = unit_population(units)
    fac_by_unit = fac_inside.groupby(["sangkat_id", "vertical"]).size()
    unit_recs, unit_feats = [], []
    for row, geom_m in zip(units.itertuples(index=False), units_m.geometry):
        sid = row.sangkat_id
        grp = hex_by_unit.get_group(sid) if sid in hex_by_unit.groups else hexdf.iloc[0:0]
        c = row.geometry.representative_point()
        rec = {
            "sangkat_id": sid, "name": row.name, "name_km": row.name_km, "khan": row.khan,
            "level": admin_level, "area_km2": r(geom_m.area / 1e6, 2),
            "population": int(round(unit_pop[sid])), "hex_count": int(len(grp)),
            "clinic_count": int(fac_by_unit.get((sid, "clinic"), 0)),
            "school_count": int(fac_by_unit.get((sid, "school"), 0)),
            "place_counts": {g: int(n) for g, n in place_counts.loc[sid].sort_index().items()}
            if sid in place_counts.index.get_level_values(0) else {},
            "label_lat": r(c.y, 6), "label_lon": r(c.x, 6),
        }
        unit_recs.append(rec)
        simple = row.geometry.simplify(0.0002, preserve_topology=True)
        geo = json.loads(json.dumps(mapping(simple)))
        unit_feats.append({"type": "Feature", "properties": rec, "geometry": round_coords(geo)})
    write_json(out / "sangkats.json", {"meta": {k: meta[k] for k in ("dataset", "is_sample", "data_updated",
                                                                    "admin_unit_level")}
                                       | {"source": admin_source}, "sangkats": unit_recs})
    write_json(out / "sangkats.geojson", {"type": "FeatureCollection", "features": unit_feats})

    REPORT["hexes"] = {
        "count": len(records),
        "population_total": int(sum(x["population"] for x in records)),
        "zero_population_hexes": int(sum(x["population"] == 0 for x in records)),
        "nearest_clinic_km": describe(hexdf["nearest_clinic_km"]),
        "nearest_school_km": describe(hexdf["nearest_school_km"]),
        "gap_score_clinic": describe(hexdf["gap_score_clinic"]),
        "gap_score_school": describe(hexdf["gap_score_school"]),
    }
    REPORT["facilities_per_unit"] = {
        rec["name"]: {"clinic": rec["clinic_count"], "school": rec["school_count"],
                      "population": rec["population"]} for rec in unit_recs}
    (out / "build_report.json").write_text(json.dumps(REPORT, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps({k: REPORT[k] for k in ("facilities", "hexes")}, indent=2, ensure_ascii=False))


def describe(series: pd.Series) -> dict:
    q = series.quantile([0.0, 0.25, 0.5, 0.75, 0.95, 1.0]).to_numpy()
    return {"min": r(q[0], 3), "p25": r(q[1], 3), "median": r(q[2], 3), "p75": r(q[3], 3),
            "p95": r(q[4], 3), "max": r(q[5], 3)}


def round_coords(geo):
    def rc(c):
        if isinstance(c[0], (int, float)):
            return [r(c[0], 6), r(c[1], 6)]
        return [rc(x) for x in c]
    return {"type": geo["type"], "coordinates": rc(geo["coordinates"])}


if __name__ == "__main__":
    main()
