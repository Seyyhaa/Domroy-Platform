"""Phase 1 audit. Measures the raw sources; changes nothing in raw/.

    python src/audit.py    writes reports/audit.json
"""
import json
import sys

import geopandas as gpd
import numpy as np
import pandas as pd
from rapidfuzz import fuzz

import geo
from fetch import sha256
from geo import CFG, RAW, ROOT, UTM

# National Institute of Statistics projection for 2025 (district table 4.12)
NIS_2025 = {"Chamkar Mon + Boeng Keng Kang": 87828 + 94171, "Doun Penh": 203301, "Prampir Meakkakra": 97124,
            "Tuol Kouk": 184184, "Dangkao": 183178, "Mean Chey": 282067, "Russey Keo": 313000,
            "Saensokh": 209024, "Pur SenChey + Kamboul": 236916 + 89861, "Chraoy Chongvar": 194184,
            "Praek Pnov": 214429, "Chbar Ampov": 198978}
MERGED = {"Chamkar Mon": "Chamkar Mon + Boeng Keng Kang", "Pur SenChey": "Pur SenChey + Kamboul"}
OV_HEALTH = ["hospital", "health_care", "doctors_office", "outpatient_care_facility", "family_practice",
             "maternity_center", "pediatric_clinic", "obstetrics_and_gynecology",
             "reproductive_perinatal_and_womens_care", "surgery_center", "internal_medicine"]
OV_SCHOOL = ["school", "education", "private_school", "high_school", "preschool", "elementary_school",
             "middle_school", "public_school"]


def pct(a, b):
    return round(100 * a / b, 1) if b else None


def similar(a, b):
    return bool(isinstance(a, str) and isinstance(b, str) and fuzz.token_set_ratio(a.lower(), b.lower()) >= 85)


def main():
    out = {"settings": CFG}
    inv = json.loads((RAW / "inventory.json").read_text())
    out["checksums_match"] = all(sha256(RAW / f) == m["sha256"] for f, m in inv.items())

    # 1. Boundaries
    city, khans = geo.osm_boundaries()
    raw_c, shift, spread = geo.communes(correct=False)
    com, _, _ = geo.communes()
    out["boundary"] = {
        "city_km2": round(city.area / 1e6, 1), "khans": len(khans), "communes": len(com),
        "commune_layer_offset_m": [round(float(v), 1) for v in shift],
        "commune_layer_offset_total_m": round(float(np.hypot(*shift)), 1),
        "offset_spread_between_khans_m": round(spread, 2),
        "commune_overlap_with_city_before_pct": pct(raw_c.geometry.union_all().intersection(city).area, city.area),
        "commune_overlap_with_city_after_pct": pct(com.geometry.union_all().intersection(city).area, city.area),
        "invalid_shapes": int((~com.is_valid).sum())}
    official = geo.load_official()
    test = {}
    for label in ("health centres 2010", "upper secondary schools 2012"):
        pts = official[label]
        test[label] = {"places": len(pts)}
        for when, layer in (("before", raw_c), ("after", com)):
            j = gpd.sjoin(pts, layer[["com_name", "geometry"]], how="left", predicate="within")
            test[label][f"in_named_commune_{when}"] = int(sum(
                fuzz.token_sort_ratio(str(a).lower(), str(b).lower()) >= 75 for a, b in zip(j.commune, j.com_name)))
    out["boundary"]["named_commune_test"] = test

    # 2. Population
    x, y, p = geo.population("total", city)
    pts = gpd.GeoDataFrame({"p": p}, geometry=gpd.points_from_xy(x, y), crs=UTM)
    by = gpd.sjoin(pts, khans, predicate="within").groupby("khan").p.sum().rename(index=MERGED)
    out["population"] = {
        "city_total": round(float(p.sum())), "populated_squares": len(p),
        "largest_square": round(float(p.max())),
        "ages_5_to_19": {a: round(float(geo.population(f"age{a}", city)[2].sum())) for a in ("05", "10", "15")},
        "nis_projection_total": sum(NIS_2025.values()),
        "by_khan": {k: {"worldpop": round(float(v)), "nis_2025": NIS_2025[k],
                        "difference_pct": round(100 * (float(v) / NIS_2025[k] - 1), 1)} for k, v in by.items()}}

    # 3. Facility sources
    near = city.buffer(CFG["context_buffer_m"])
    osm = {k: geo.load_osm(k) for k in ("health", "education")}
    ov = geo.load_overture()
    ov_city = ov[ov.within(city)]
    out["osm"] = {}
    pools = {}
    for k, keep in (("health", geo.OSM_HEALTH), ("education", geo.OSM_SCHOOL)):
        d = osm[k]
        c = d[d.representative_point().within(city)]
        s = c[c.amenity.isin(keep)]
        out["osm"][k] = {"in_city": len(c), "by_type": c.amenity.fillna("missing").value_counts().to_dict(),
                         "in_scope": len(s), "in_scope_without_name": int(s.name.isna().sum()),
                         "repeated_ids": int(d.sid.duplicated().sum())}
        pools[k] = [d[d.representative_point().within(near) & d.amenity.isin(keep)]]
    out["overture"] = {
        "in_city": len(ov_city), "without_category": int(ov_city.category.isna().sum()),
        "without_name": int(ov_city.name.isna().sum()), "repeated_ids": int(ov.sid.duplicated().sum()),
        "below_confidence_limit": int((ov_city.confidence < CFG["min_overture_confidence"]).sum()),
        "with_operating_status": int(ov_city.operating_status.notna().sum()),
        "origin": ov_city.dataset.value_counts().to_dict()}
    xy = pd.Series(list(zip(ov_city.geometry.x.round(1), ov_city.geometry.y.round(1))))
    vc = xy.value_counts()
    out["overture"]["points_sharing_a_location"] = int(vc[vc > 1].sum())
    out["overture"]["locations_with_10_or_more"] = int((vc >= 10).sum())
    stacked = set(vc[vc >= 10].index)
    ov_city = ov_city.assign(stacked=[v in stacked for v in xy])
    for k, cats in (("health", OV_HEALTH), ("education", OV_SCHOOL)):
        s = ov_city[ov_city.category.isin(cats)]
        ok = s[s.confidence >= CFG["min_overture_confidence"]]
        dup = geo.close_pairs(ok.geometry, 50)
        n = ok.name.to_list()
        out["overture"][k] = {
            "candidates": len(s), "by_category": s.category.value_counts().to_dict(),
            "at_or_above_confidence_limit": len(ok),
            "of_those_on_a_location_shared_by_10_or_more": int(ok.stacked.sum()),
            "suspected_duplicate_pairs_50m_similar_name": int(sum(similar(n[a], n[b]) for a, b in dup))}
        o = pools[k][0]
        j = gpd.sjoin_nearest(ok[["name", "geometry"]], o[["name", "name_en", "geometry"]].rename(
            columns={"name": "o1", "name_en": "o2"}), max_distance=150, distance_col="d")
        out["overture"][k]["also_in_osm_150m_similar_name"] = int(j[[similar(a, b) or similar(a, c) for a, b, c in zip(
            j.name, j.o1, j.o2)]].index.nunique())
        w = ov[ov.within(near) & ov.category.isin(cats)]
        pools[k] += [w[w.confidence >= CFG["min_overture_confidence"]], w]

    # 4. Official lists against what the open maps contain
    out["official"] = {}
    for label, pts in official.items():
        k = "education" if "school" in label else "health"
        o, hi, al = pools[k]
        q = np.c_[pts.geometry.x, pts.geometry.y]
        inside = pts.within(city)
        row = {"places": len(pts), "inside_city": int(inside.sum())}
        d = {"osm": geo.nearest_m(q, o.geometry), "overture": geo.nearest_m(q, hi.geometry)}
        d["either"] = np.minimum(d["osm"], d["overture"])
        for s, v in d.items():
            row[f"within_200m_{s}"], row[f"within_500m_{s}"] = int((v <= 200).sum()), int((v <= 500).sum())
        far = d["either"] > 200
        row["not_found_200m"] = [{"name": n, "commune": c, "nearest_m": round(float(m))} for n, c, m in zip(
            pts.name[far], pts.commune[far], d["either"][far])]
        out["official"][label] = row
    a, b = official["health centres 2010"], official["insured health facilities 2019"]
    d = np.hypot(np.subtract.outer(a.geometry.x.to_numpy(), b.geometry.x.to_numpy()),
                 np.subtract.outer(a.geometry.y.to_numpy(), b.geometry.y.to_numpy())).min(axis=1)
    out["official"]["health_centres_with_insured_facility_within_200m"] = [n for n, m in zip(a["name"], d) if m <= 200]
    s = official["upper secondary schools 2012"]
    out["official"]["upper secondary schools 2012"]["median_students_per_class"] = round(
        float((s.enrolment / s.classes).median()), 1)

    # 5. Land price
    lp = gpd.read_file(RAW / "odc_land_price_2011.geojson")
    out["land_price"] = {"road_sections": len(lp), "crs": str(lp.crs), "price_usd_per_m2": [
        int(lp.pri_sqm_us.min()), int(lp.pri_sqm_us.max())], "missing_price": int(lp.pri_sqm_us.isna().sum()),
        "inside_city_pct": pct(int(lp.to_crs(UTM).intersects(city).sum()), len(lp)),
        "sections_by_khan": lp.district.value_counts().to_dict()}

    (ROOT / "reports").mkdir(exist_ok=True)
    (ROOT / "reports" / "audit.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(out, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
