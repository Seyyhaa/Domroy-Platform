"""Phase 2: turn raw sources into one checked facility table.

    python src/clean.py    writes final/facilities.csv and reports/review_*.csv

Nothing in raw/ is changed. Every record keeps the ids of all sources it came
from, the rule that set its type, and how far its location can be trusted.
"""
import hashlib
import json
import re
import sys

import geopandas as gpd
import numpy as np
import pandas as pd
from rapidfuzz import fuzz
from scipy.spatial import cKDTree

import geo
from audit import OV_HEALTH, OV_SCHOOL
from geo import CFG, ROOT, UTM

RULES = json.loads((ROOT / "config" / "type_rules.json").read_text())
STACK = 10          # this many places on one point means a placeholder location
SAME_M = 50         # merge similar names within this distance
SAME_NAME_M = 150   # merge identical names within this distance
FULL_NAMES = {"120102": "Boeng Keng Kang Ti Muoy", "120103": "Boeng Keng Kang Ti Pir",
           "120104": "Boeng Keng Kang Ti Bei", "120106": "Tuol Svay Prey Ti Muoy",
           "120107": "Tuol Svay Prey Ti Pir", "120704": "Kilomaetr Lekh Pram Muoy",
           "120711": "Chrang Chamreh Ti Muoy", "120712": "Chrang Chamreh Ti Pir"}
GENERIC = re.compile(
    r"\b(the|hospital|clinic|clinique|polyclinic|poly|cabinet|medical|cent(er|re)|maternity|and|international|school|"
    r"primary|secondary|high|elementary|kindergarten|preschool|phnom|penh|cambodia|dr|branch|campus)\b|"
    r"មន្ទីរ|ពេទ្យ|គ្លីនិក|សម្រាក|សំរាក|ពហុព្យាបាល|ព្យាបាល|និង|សម្ភព|សាលារៀន|សាលា|បឋមសិក្សា|អនុវិទ្យាល័យ|វិទ្យាល័យ|"
    r"មណ្ឌលសុខភាព|អន្តរជាតិ|ភ្នំពេញ|[^\w\s\u1780-\u17d3]", re.I)


def hit(patterns, text):
    for label, pat in patterns.items():
        if re.search(pat, text, re.I):
            return label
    return None


def classify(service, name, trusted_source=False, category=None):
    """Return (type, rule). Type None means out of scope, 'unsure' means a person must look."""
    r = RULES[service]
    if not isinstance(name, str) or not name:
        return ("clinic" if service == "health" else "school", "unnamed, source type kept") if trusted_source \
            else ("unsure", "no name")
    inc = hit(r["include"], name)
    out = hit(r["exclude"], name)
    if service == "health":
        if out:
            # a polyclinic or maternity clinic that also names a specialty is still general care
            if out not in ("dental", "animal") and re.search(r["override"], name, re.I):
                return inc or "clinic", "name: general care with a specialty"
            return None, out
        if re.search(r["pharmacy"], name, re.I) and inc not in ("hospital", "health centre", "clinic"):
            return None, "pharmacy"
        if inc:
            return inc, "name: " + inc
        return ("clinic", "source type kept") if trusted_source else ("unsure", "no health word in the name")
    if out:
        return None, out
    if inc:
        return inc, "name: " + inc
    if trusted_source or category in r["trusted_categories"]:
        return "school", "source type kept"
    return "unsure", "weak school word" if re.search(r["weak"], name, re.I) else "no school word in the name"


def core(name):
    """Name without generic words, for comparing two records."""
    if not isinstance(name, str):
        return ""
    s = " ".join(GENERIC.sub(" ", name.lower()).split())
    return s if len(s) >= 3 else " ".join(name.lower().split())


def similar(a, b):
    a, b = core(a), core(b)
    return bool(a and b) and fuzz.token_sort_ratio(a, b) >= 85


def gather(service, near):
    """All candidate records for one service, before merging."""
    rows = []
    kind = "health" if service == "health" else "education"
    o = geo.load_osm(kind)
    o = o[o.amenity.isin(geo.OSM_HEALTH if service == "health" else geo.OSM_SCHOOL)]
    o = o[o.representative_point().within(near)]
    for r in o.itertuples():
        names = [n for n in (r.name, r.name_en) if isinstance(n, str)]
        t, rule = classify(service, " ".join(dict.fromkeys(names)) or None, True)
        if t and "source type kept" in rule:
            t = {"hospital": "hospital", "doctors": "doctor", "kindergarten": "kindergarten"}.get(r.amenity, t)
        rows.append(dict(sid=r.sid, name=r.name if isinstance(r.name, str) else r.name_en, name_en=r.name_en,
                         category=r.amenity, kind=t, rule=rule, location="mapped", rank=0, geometry=r.geometry,
                         confidence=np.nan))
    v = geo.load_overture()
    v = v[v.within(near)]
    v["stack"] = v.groupby([v.geometry.x.round(1), v.geometry.y.round(1)]).sid.transform("size")
    v = v[v.confidence >= CFG["min_overture_confidence"]]
    cats = (OV_HEALTH if service == "health" else OV_SCHOOL)
    listed_extra = RULES["extra_overture_categories"][service]
    other = RULES["other_category"][service]
    fixes = pd.read_csv(ROOT / "config" / "corrections.csv")
    drop = {geo.clean_name(n) for n in fixes[(fixes.service == service) & (fixes.decision == "not_a_facility")].name}
    for r in v[~v.category.isin(other["never"]) & ~v.name.isin(drop)].itertuples():
        main = r.category in cats
        t, rule = classify(service, r.name, False, r.category)
        # doctors, weak words and generic "សាលា" are only trusted inside a matching category
        if not main and t in (None, "unsure"):
            continue
        if not main and not (r.category is None or r.category != r.category or r.category in listed_extra):
            # filed under an unrelated category, for example a clinic listed as a grocery store
            if t == "doctor" and not re.search(other["counted"], r.name, re.I):
                continue
            if not re.search(other["counted"], r.name, re.I):
                t, rule = "unsure", "clear name needed: filed under " + r.category
        elif not main and t == "doctor" and not re.search(other["counted"], r.name, re.I):
            continue
        rows.append(dict(sid=r.sid, name=r.name, name_en=None, category=r.category, kind=t, rule=rule,
                         location="placeholder" if r.stack >= STACK else "listed", rank=2,
                         geometry=r.geometry, confidence=r.confidence))
    for label, pts in geo.load_official().items():
        if ("school" in label) != (service == "education"):
            continue
        for i, r in enumerate(pts.itertuples()):
            t = "health centre" if label.startswith("health centres") else classify(service, r.name, True)[0] or "clinic"
            rows.append(dict(sid=f"official:{label}#{i}", name=r.name, name_en=None, category=label, kind=t,
                             rule="official list", location="official list", rank=1, geometry=r.geometry,
                             confidence=np.nan))
    d = gpd.GeoDataFrame(rows, geometry="geometry", crs=UTM)
    d["service"] = service
    return d


def merge(d):
    """Group records of one place. Returns a group number per row."""
    d = d.reset_index(drop=True)
    pt = d.representative_point()
    xy = np.c_[pt.x, pt.y]
    parent = list(range(len(d)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def join(i, j):
        parent[max(find(i), find(j))] = min(find(i), find(j))

    names, loc, cat = d.name.to_list(), d.location.to_list(), d.kind.to_list()
    for i, j in cKDTree(xy).query_pairs(300, output_type="ndarray"):
        dist = d.geometry[i].distance(d.geometry[j])
        a, b = names[i], names[j]
        named = isinstance(a, str) and isinstance(b, str)
        if named and dist <= SAME_M and similar(a, b):
            join(i, j)
        elif named and dist <= SAME_NAME_M and core(a) == core(b):
            join(i, j)
        elif "official list" in (loc[i], loc[j]) and cat[i] == cat[j] == "health centre":
            join(i, j)      # the lists use English or Khmer names, so names cannot be compared
        elif not named and dist <= 25:
            join(i, j)      # an unnamed point or ground beside a named one
    # an exact name with only a placeholder location belongs to the place of that name elsewhere
    good = {}
    for i, n in enumerate(names):
        if isinstance(n, str) and loc[i] != "placeholder":
            good.setdefault(core(n), []).append(i)
    for i, n in enumerate(names):
        if loc[i] == "placeholder" and isinstance(n, str) and len(core(n)) >= 5:
            twins = {find(k) for k in good.get(core(n), [])}
            if len(twins) == 1:
                join(i, twins.pop())
    return [find(i) for i in range(len(d))]


def collapse(d, city, com):
    out = []
    for _, g in d.groupby("group"):
        g = g.sort_values(["rank", "confidence"], ascending=[True, False])
        solid = g[g.location != "placeholder"]
        best = (solid if len(solid) else g).iloc[0]
        named = g[g.name.notna()]
        types = g.kind[g.rule.str.startswith(("name", "official"))]
        t = types.iloc[0] if len(types) else best.kind
        p = best.geometry.representative_point()
        out.append(dict(
            service=best.service, kind=t, name=named.name.iloc[0] if len(named) else None,
            x=p.x, y=p.y, ground=best.geometry if best.geometry.geom_type != "Point" else None,
            location=best.location, counts_for_coverage=best.location != "placeholder",
            confidence=round(float(g.confidence.max()), 3) if g.confidence.notna().any() else None,
            rule=best.rule, records=len(g), sources=";".join(sorted({s.split(":")[0] for s in g.sid})),
            source_ids=";".join(sorted(g.sid))))
    f = pd.DataFrame(out)
    f["geometry"] = [r.ground if r.ground is not None else gpd.points_from_xy([r.x], [r.y])[0] for r in f.itertuples()]
    f = gpd.GeoDataFrame(f.drop(columns="ground"), geometry="geometry", crs=UTM)
    pts = gpd.GeoDataFrame(geometry=gpd.points_from_xy(f.x, f.y), crs=UTM)
    f["in_city"] = pts.within(city).to_numpy()
    j = gpd.sjoin_nearest(pts, com[["com_code", "sangkat", "khan", "geometry"]], max_distance=300)
    j = j[~j.index.duplicated()]
    for c in ("com_code", "sangkat", "khan"):
        f[c] = j[c].reindex(f.index)
    f.loc[~f.in_city, ["com_code", "sangkat", "khan"]] = None
    f["id"] = [r.service[0] + "-" + hashlib.sha1(r.source_ids.encode()).hexdigest()[:10] for r in f.itertuples()]
    ll = gpd.GeoSeries(pts.geometry, crs=UTM).to_crs(geo.LL)
    f["lat"], f["lon"] = ll.y.round(6).to_numpy(), ll.x.round(6).to_numpy()
    return f.sort_values("id").reset_index(drop=True)


def named_communes():
    com, _, _ = geo.communes()
    com["com_code"] = com.com_code.astype(int).astype(str)
    com["sangkat"] = [FULL_NAMES.get(c, n) for c, n in zip(com.com_code, com.com_name)]
    return com


def main():
    city, _ = geo.osm_boundaries()
    com = named_communes()
    near = city.buffer(CFG["context_buffer_m"])
    keep, dropped, stats = [], [], {}
    for service in ("health", "education"):
        d = gather(service, near)
        ok = d[d.kind.notna() & (d.kind != "unsure")].copy()
        dropped.append(d[d.kind.isna() | (d.kind == "unsure")])
        ok = ok.reset_index(drop=True)
        ok["group"] = merge(ok)
        f = collapse(ok, city, com)
        keep.append(f)
        c = f[f.in_city]
        stats[service] = {
            "candidate_records": len(d), "removed_out_of_scope": d[d.kind.isna()].rule.value_counts().to_dict(),
            "left_for_review": int((d.kind == "unsure").sum()), "kept_records": len(ok), "places_after_merge": len(f),
            "places_in_city": len(c), "by_type": c.kind.value_counts().to_dict(),
            "location": c.location.value_counts().to_dict(),
            "count_for_coverage_in_city": int(c.counts_for_coverage.sum()),
            "found_in_more_than_one_source": int(c.sources.str.contains(";").sum()),
            "official_only": int((c.sources == "official").sum())}
    f = pd.concat(keep, ignore_index=True)
    cols = ["id", "service", "kind", "name", "lat", "lon", "sangkat", "khan", "com_code", "in_city", "location",
            "counts_for_coverage", "confidence", "rule", "records", "sources", "source_ids"]
    (ROOT / "final").mkdir(exist_ok=True)
    f[cols].rename(columns={"kind": "type"}).to_csv(ROOT / "final" / "facilities.csv", index=False)
    f[["id", "service", "counts_for_coverage", "geometry"]].to_parquet(ROOT / "final" / "facility_shapes.parquet")
    r = pd.concat(dropped)
    pts = r.representative_point()
    r = r.assign(in_city=pts.within(city), lat=pts.to_crs(geo.LL).y.round(6), lon=pts.to_crs(geo.LL).x.round(6))
    rc = ["service", "sid", "name", "category", "rule", "location", "confidence", "in_city", "lat", "lon"]
    r[r.kind == "unsure"][rc].to_csv(ROOT / "reports" / "review_unsure_type.csv", index=False)
    r[r.kind.isna()][rc].to_csv(ROOT / "reports" / "removed_out_of_scope.csv", index=False)
    f[~f.counts_for_coverage & f.in_city][cols].to_csv(ROOT / "reports" / "review_placeholder_location.csv", index=False)
    (ROOT / "reports" / "clean.json").write_text(json.dumps(stats, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(stats, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
