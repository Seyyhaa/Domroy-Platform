# 01_data.md: Data pipeline (child of PARENT.md)

**Owner:** Lean Sokkong · **Delivers by:** checkpoint A (sample hex file, 21 Dec), full file by checkpoint B (22 Dec)

**Status (20 Dec): mostly done, ahead of checkpoint A.** The full real hex file is built and validated (PR 2). Remaining: OSM points (laptop fetch), real land-price bands, and the scoring follow-ups in `04_scoring_ai.md`.

| Built | Value |
|---|---|
| Hexes | 804 (H3 resolution 8), population 2.55 million (WorldPop 2025) |
| Sangkats | 96 real Sangkats in 12 Khans (Open Development Cambodia, 2015 boundaries) |
| Facilities inside the city | 2,055: 1,034 schools, 62 kindergartens, 458 hospitals, 204 clinics, 297 pharmacies |
| Places (Business finder) | 36,824 places, 745 specific types |

## Goal
Turn open data into one clean hex-grid file for Phnom Penh that matches the **Hex object** contract in PARENT.md, plus a data dictionary and a quality note.

## Inputs
| Source | Use | Status |
|---|---|---|
| WorldPop 100 m grid (Cambodia, 2025, R2025A) | population | **in use**, CC BY 4.0 |
| Overture Maps Places (release 2026-12-16.0, pinned) | facilities and all places | **in use**, CDLA-Permissive-2.0. Main facility source |
| OpenStreetMap land use and roads (via Overture) | school/hospital grounds, road score | **in use**, ODbL, "© OpenStreetMap contributors" |
| OpenStreetMap points (Overpass) | extra clinics, schools | **missing**: OSM servers refuse the cloud machine. A teammate fetches from a laptop (`data/README.md`) |
| Open Development Cambodia | Sangkat boundaries (2015) | **in use**, CC BY-SA 4.0 |
| Sangkat land-price ranges | affordability band | **missing**: a distance-from-centre estimate is used and flagged in `meta.proxy_fields` |

Download everything on day 1 into `data/raw/` (never edit). No live API calls in production.

## Outputs
- [x] `data/clean/facilities.csv` (facility_id, name, type, lat, lon, source, status, sangkat_id)
- [x] `data/clean/hexes.json` (Hex object contract) and `hexes.geojson` for the map
- [x] `data/clean/sangkats.json` and `sangkats.geojson`
- [x] `data/clean/places.csv`: every place with its specific type, brand, chain size and contact flags (for the Business finder)
- [x] `data/clean/place_types.json` (type list with counts) and `hex_place_counts.json` (count of each type per hex)
- [x] `docs/data_dictionary.md` (column, type, meaning, source)
- [x] `docs/data_quality.md` (EDA findings and known limits)
- [x] `docs/business_location_signals.md` (what open data can and cannot say for small businesses)
- [x] `data/scripts/` reproduce everything from raw (`build.py`, `validate.py`)

## Steps
1. [x] Clip all data to Phnom Penh; one CRS (EPSG:4326 for storage, metric CRS such as UTM 48N for distances).
2. [x] Keep only clinics, hospitals, pharmacies, schools, kindergartens. Map to two verticals: `clinic`, `school`.
3. [x] De-duplicate OSM land use vs Overture (231 pairs merged). Keep a `source` column. Repeat when OSM points arrive.
4. [x] Assign each facility and hex to a Sangkat.
5. [x] Build hex grid (H3 resolution 8, about 0.7 km² per cell).
6. [x] Per hex: population sum, nearest clinic/school distance, counts within 1 km, road score, land price band (estimate).
7. [x] Hand off to `04_scoring_ai.md`: current gap scores are computed in the build. Formula choice still pending.
8. [x] Write the data dictionary and quality note.
9. [x] Keep every place type for the Business finder (`places.csv`, `place_types.json`, `hex_place_counts.json`).

## Remaining work
| Task | Who | By |
|---|---|---|
| Fetch OSM points from a laptop and rebuild (`data/README.md`, "Adding OpenStreetMap") | a teammate with a normal connection (to assign) | checkpoint B, 22 Dec |
| Find public Sangkat land-price ranges, save as `data/raw/land_price/land_price_bands.csv`, rebuild | to assign | checkpoint B, 22 Dec |
| Verify the six input files (`hexes.json`, `sangkats.json`, `facilities.csv`, `places.csv`, `place_types.json`, `hex_place_counts.json`): schema, types, null rates, CRS, unique ids, H3 resolution 8 (checklist below) | Lean Sokkong | 21–22 Dec |
| Add a combined health count (clinic + hospital, pharmacies excluded) per hex for the formula comparison | Lean Sokkong | 22 Dec |
| Add fields the chosen gap formula needs (`04_scoring_ai.md`) and rebuild | Lean Sokkong | 23 Dec |
| Category mapping from the 745 place types to analytical categories (cafe = `cafe` + `coffee_shop`, schools and universities, offices, markets, hotels, other demand generators), in one config file, original type kept | Lean Sokkong | 22–23 Dec |
| Merge PR 2 into `main` | Kruy Seyha | 21 Dec |

## Quality checks (from training)
| Check | Test |
|---|---|
| Completeness | share of facilities with name/type/coordinates |
| Accuracy | any point outside Phnom Penh; implausible coordinates |
| Consistency | name spellings, duplicate points |
| Timeliness | record the date of each source; show "Data updated" in the app |

## Verification checklist (refined scope, 21–22 Dec)
If an expected file is missing, record its exact filename and stop dependent work.
- [ ] All six files exist; column names, types, null rates and sample rows inspected
- [ ] Coordinate fields and CRS checked before every spatial join
- [ ] H3 ids valid, resolution 8, no duplicates; population aggregation aligns with the grid
- [ ] Each facility in the right H3 cell; Sangkat assignment spatially consistent
- [ ] Points near Sangkat boundaries and rivers inspected for wrong assignment
- [ ] Duplicate-risk check across Overture and OSM using several signals (near-identical coordinates, similar names, compatible categories, phone, website or social link, brand). Mark as *suspected* until there is evidence; keep source ids and provenance
- [ ] Results written to `docs/data_quality.md`

## EDA to report
Facilities per Khan, population total vs expectations, distance-to-nearest distribution, missing-value rate, top 5 data problems found and how fixed.

## Acceptance tests
All pass in `validate.py --rebuild` (20 Dec build).
- [x] `hexes.json` validates against the contract (script checks every field and type)
- [x] No facility or hex outside the Phnom Penh boundary
- [x] No duplicate `hex_id`; no null population
- [x] Rebuilding from `data/raw` reproduces the same output
- [x] File size under 10 MB (`hexes.json` is about 0.2 MB; `places.csv` is 5.7 MB and is not loaded by the map)
- [x] Data dictionary covers every column

## Agent prompt template
> Goal: <one step above>. Inputs: <files>. Output: <file and schema from PARENT.md>. Constraints: do not modify `data/raw`; do not invent data; list assumptions. Acceptance tests: <copy list>. Make one small change and show the diff.

## Risks
Facility coverage is what the internet has mapped, so informal clinics and small public schools may be missing and outer Khans may look more underserved than they are. WorldPop is a model estimate; Sangkat boundaries are from 2015; land price is an estimate. No open source has ratings or foot traffic. Mitigation: two facility types only, add OSM points, document limits in `docs/data_quality.md`, allow community reports later.
