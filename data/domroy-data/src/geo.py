"""Shared loading helpers: boundaries, raw facility points, distances."""
import json
import struct
import unicodedata
import zipfile
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
from rasterio.windows import from_bounds
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
CFG = json.loads((ROOT / "config" / "settings.json").read_text())
LL, UTM = CFG["crs_storage"], CFG["crs_metric"]
OSM_HEALTH = ["clinic", "hospital", "doctors"]
OSM_SCHOOL = ["school", "kindergarten"]


def clean_name(x):
    """NFC, no zero-width characters, single spaces. Missing stays missing."""
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return None
    x = unicodedata.normalize("NFC", str(x))
    x = "".join(ch for ch in x if unicodedata.category(ch) != "Cf")
    return " ".join(x.split()) or None


def ewkb_xy(series):
    """ODC datastore geometry: little-endian EWKB points in EPSG:32648."""
    return np.array([struct.unpack("<dd", bytes.fromhex(v)[-16:]) for v in series])


def osm_boundaries():
    b = gpd.read_parquet(RAW / "overture_boundaries.parquet").to_crs(UTM)
    city = b[b.subtype == "region"].geometry.union_all()
    khans = b[b.subtype == "county"][["names", "geometry"]].copy()
    khans["khan"] = khans.names.map(lambda n: n["primary"])
    return city, khans[["khan", "geometry"]].reset_index(drop=True)


def communes(correct=True):
    """ODC 2014 communes. The layer sits about 530 m off, so it is moved to match OSM.

    The offset is measured, not typed in: each district is paired with the OSM
    Khan of the same area and the median centroid difference is applied.
    """
    c = gpd.read_file(RAW / "odc_communes_2014.geojson")
    c = c[c.pro_code == 12].to_crs(UTM)[["com_code", "com_name", "dis_code", "geometry"]].reset_index(drop=True)
    _, khans = osm_boundaries()
    d = c.dissolve("dis_code")
    shifts, name = [], {}
    for code, g in d.geometry.items():
        j = (khans.geometry.area - g.area).abs().idxmin()
        k = khans.geometry[j]
        if abs(k.area - g.area) / g.area > 0.001:
            raise ValueError(f"district {code} has no Khan of equal area")
        shifts.append((k.centroid.x - g.centroid.x, k.centroid.y - g.centroid.y))
        name[code] = khans.khan[j]
    shift = np.median(shifts, axis=0)
    spread = float(np.abs(np.array(shifts) - shift).max())
    c["khan"] = c.dis_code.map(name)
    if correct:
        c["geometry"] = c.translate(*shift)
    return c, shift, spread


def load_osm(kind):
    parts = []
    for g in ("points", "polygons"):
        z = zipfile.ZipFile(RAW / f"osm_{kind}_{g}.zip")
        member = next(n for n in z.namelist() if n.endswith(".geojson"))
        parts.append(gpd.read_file(z.open(member)))
    d = gpd.GeoDataFrame(pd.concat(parts, ignore_index=True), crs=LL).to_crs(UTM)
    d["name"] = d["name"].map(clean_name)
    d["name_en"] = d["name:en"].map(clean_name)
    d["sid"] = "osm:" + d.osm_type.astype(str) + "/" + d.osm_id.astype(str)
    return d[["sid", "name", "name_en", "amenity", "geometry"]]


def load_overture():
    p = gpd.read_parquet(RAW / "overture_places.parquet").to_crs(UTM)
    p["name"] = p.names.map(lambda n: clean_name(n["primary"]) if n else None)
    p["category"] = p.taxonomy.map(lambda t: t["primary"] if t else None)
    p["group"] = p.taxonomy.map(lambda t: list(t["hierarchy"])[0] if t else None)
    p["dataset"] = p.sources.map(lambda s: s[0]["dataset"])
    p["sid"] = "overture:" + p.id
    return p[["sid", "name", "category", "group", "confidence", "dataset", "operating_status", "geometry"]]


def load_official():
    """Three official lists published by ODC, as points in metres."""
    h = pd.read_csv(RAW / "odc_health_centres_2010.csv")
    h = h[h.PNAME.str.contains("Phnom", na=False)]
    s = pd.read_csv(RAW / "odc_lycees_2012.csv")
    s = s[s.PROVINCE.str.contains("Phnom", na=False)]
    n = pd.read_csv(RAW / "odc_nssf_2019.csv")
    n = n[n.province.str.contains("ភ្នំពេញ", na=False)]
    out = {}
    hx, sx = ewkb_xy(h.the_geom), ewkb_xy(s.the_geom)
    out["health centres 2010"] = gpd.GeoDataFrame(
        {"name": h.FACILITNAM.map(clean_name).values, "commune": h.CNAME.values},
        geometry=gpd.points_from_xy(hx[:, 0], hx[:, 1]), crs=UTM)
    out["insured health facilities 2019"] = gpd.GeoDataFrame(  # x holds latitude, y longitude
        {"name": n["name"].map(clean_name).values,
         "commune": n.commune.values}, geometry=gpd.points_from_xy(n.y, n.x), crs=LL).to_crs(UTM)
    out["upper secondary schools 2012"] = gpd.GeoDataFrame(
        {"name": s.SCHOOL_NAM.map(clean_name).values, "commune": s.COMMUNE.values,
         "classes": s.CLASSES.values, "enrolment": s.Enrol.values},
        geometry=gpd.points_from_xy(sx[:, 0], sx[:, 1]), crs=UTM)
    return out


def population(kind, geom_utm):
    """(x, y, people) in metres for every populated 100 m square whose centre is inside geom."""
    area = gpd.GeoSeries([geom_utm], crs=UTM).to_crs(LL)
    with rasterio.open(RAW / f"worldpop_{kind}_{CFG['population_year']}.tif") as src:
        w = from_bounds(*area.total_bounds, transform=src.transform).round_offsets().round_lengths()
        a = src.read(1, window=w).astype("float64")
        t = src.window_transform(w)
        nodata = src.nodata
    r, c = np.nonzero((a != nodata) & (a > 0))
    xs, ys = rasterio.transform.xy(t, r, c)
    pts = gpd.GeoSeries(gpd.points_from_xy(xs, ys), crs=LL).to_crs(UTM)
    keep = pts.within(geom_utm).to_numpy()
    return pts.x.to_numpy()[keep], pts.y.to_numpy()[keep], a[r, c][keep]


def nearest_m(xy_from, geoms):
    """Metres from each point to the nearest geometry (0 inside a school ground)."""
    s = gpd.GeoSeries(gpd.points_from_xy(*np.asarray(xy_from).T), crs=UTM)
    left = gpd.GeoDataFrame(geometry=s)
    j = left.sjoin_nearest(gpd.GeoDataFrame(geometry=gpd.GeoSeries(list(geoms), crs=UTM)), distance_col="d")
    return j.groupby(level=0).d.min().to_numpy()


def close_pairs(points, metres):
    xy = np.c_[points.x, points.y]
    return cKDTree(xy).query_pairs(metres, output_type="ndarray")
