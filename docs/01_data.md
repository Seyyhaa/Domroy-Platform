# 01_data.md: Data pipeline (child of PARENT.md)

**Owner:** Lean Sokkong · **Delivers by:** checkpoint A (sample hex file, 21 Dec), full file by checkpoint B (22 Dec)

## Goal
Turn open data into one clean hex-grid file for Phnom Penh that matches the **Hex object** contract in PARENT.md, plus a data dictionary and a quality note.

## Inputs
| Source | Use | Notes |
|---|---|---|
| WorldPop 100 m grid (Cambodia) | population | check licence, credit |
| OpenStreetMap extract | clinics, hospitals, pharmacies, schools, roads | ODbL, credit |
| Overture Maps Places | extra venues, status | check licence |
| Open Development Cambodia | Khan/Sangkat boundaries | credit |
| Sangkat land-price ranges | affordability band | public ranges, mark source/date |

Download everything on day 1 into `data/raw/` (never edit). No live API calls in production.

## Outputs
- `data/clean/facilities.csv` (facility_id, name, type, lat, lon, source, status, sangkat_id)
- `data/clean/hexes.json` (Hex object contract)
- `data/clean/sangkats.json`
- `docs/data_dictionary.md` (column, type, meaning, source)
- `docs/data_quality.md` (EDA findings and known limits)
- `notebooks/` or `scripts/` that reproduce everything from raw

## Steps
1. Clip all data to Phnom Penh; one CRS (EPSG:4326 for storage, metric CRS such as UTM 48N for distances).
2. Keep only clinics, hospitals, pharmacies, schools, kindergartens. Map to two verticals: `clinic`, `school`.
3. De-duplicate OSM vs Overture (distance under ~50 m and similar name). Keep a `source` column.
4. Assign each facility and hex to a Sangkat.
5. Build hex grid (start with about 500 m cells; adjust for file size).
6. Per hex: population sum, nearest clinic/school distance, counts within 1/2/3 km, road score, land price band.
7. Hand off to `04_scoring_ai.md` for gap scores.
8. Write the data dictionary and quality note.

## Quality checks (from training)
| Check | Test |
|---|---|
| Completeness | share of facilities with name/type/coordinates |
| Accuracy | any point outside Phnom Penh; implausible coordinates |
| Consistency | name spellings, duplicate points |
| Timeliness | record the date of each source; show "Data updated" in the app |

## EDA to report
Facilities per Khan, population total vs expectations, distance-to-nearest distribution, missing-value rate, top 5 data problems found and how fixed.

## Acceptance tests
- [ ] `hexes.json` validates against the contract (script checks every field and type)
- [ ] No facility or hex outside the Phnom Penh boundary
- [ ] No duplicate `hex_id`; no null population
- [ ] Rebuilding from `data/raw` reproduces the same output
- [ ] File size under 10 MB (or split by Khan)
- [ ] Data dictionary covers every column

## Agent prompt template
> Goal: <one step above>. Inputs: <files>. Output: <file and schema from PARENT.md>. Constraints: do not modify `data/raw`; do not invent data; list assumptions. Acceptance tests: <copy list>. Make one small change and show the diff.

## Risks
Sparse or duplicate OSM tags in Cambodia; WorldPop is an estimate. Mitigation: two facility types only, document limits, allow community reports later.
