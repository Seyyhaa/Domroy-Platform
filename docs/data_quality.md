# Data quality and EDA

Build of **2026-12-20** (Overture release `2026-12-16.0`). All numbers come from `data/clean/build_report.json`, `hexes.json` and `sangkats.json`; rebuild and update this page when the data changes.

## Summary

| Item | Value |
|---|---|
| Phnom Penh boundary area | 688.5 km² (OSM relation 2199033) |
| Hexes (H3 res 8, centre inside the city) | 804, covering about 593 km² |
| Population in hexes | **2,553,217** (WorldPop 2025). The 2019 census counted about 2.28 million, so a 2025 estimate of 2.55 million is plausible |
| Hexes with zero population | 5 (river and airport cells) |
| Facilities inside the city | 2,055: 1,034 schools, 62 kindergartens, 458 hospitals, 204 clinics, 297 pharmacies |
| Admin units | 96 Sangkats in 12 Khans (ODC 2015 boundaries) |
| Sample data | **None.** Every value is from real open data, except the land-price proxy below |

**Proxy (flagged in `hexes.json` → `meta.proxy_fields`):** `land_price_band` is a distance-from-centre rule, not real prices.

## Quality checks (from training)

| Check | Result |
|---|---|
| Completeness | 100% of facilities have type, coordinates and Sangkat; 97.5% have a name (unnamed ones are OSM school grounds). Status is `unknown` for all: no source publishes opening status here |
| Accuracy | 0 facilities and 0 hex centres outside Phnom Penh (`validate.py`). Facilities up to 3 km outside are used only for distances, so border hexes are not unfairly flagged |
| Consistency | Names whitespace-normalised. 231 duplicate pairs merged (87 by distance under 50 m with similar name, 144 Overture points inside the matching OSM school/hospital ground). 8 truncated Sangkat names repaired from the Khmer names |
| Timeliness | Overture release 2026-12-16 and ODC/WorldPop downloaded 2026-12-20. WorldPop is a 2025 model estimate; Sangkat boundaries are from 2015. `meta.data_updated` = 2026-12-20 for the app |

## EDA

**Facilities and population per Khan** (sum of its Sangkats)

| Khan | Population | Clinic vertical | School vertical | People per clinic-vertical facility |
|---|---:|---:|---:|---:|
| Pur SenChey | 339,539 | 82 | 140 | 4,141 |
| Mean Chey | 316,883 | 99 | 95 | 3,201 |
| Russey Keo | 305,736 | 68 | 67 | 4,496 |
| Saensokh (Sen Sok) | 221,486 | 148 | 182 | 1,497 |
| Praek Pnov | 218,607 | 14 | 35 | 15,615 |
| Chbar Ampov | 189,041 | 30 | 81 | 6,301 |
| Chraoy Chongvar | 184,144 | 24 | 40 | 7,673 |
| Doun Penh | 181,153 | 111 | 59 | 1,632 |
| Dangkao | 180,537 | 37 | 67 | 4,879 |
| Tuol Kouk | 170,077 | 106 | 123 | 1,604 |
| Chamkar Mon | 160,586 | 174 | 180 | 923 |
| Prampir Meakkakra | 83,054 | 66 | 27 | 1,258 |

The centre (Chamkar Mon, Prampir Meakkakra, Sen Sok, Tuol Kouk, Doun Penh) has one clinic-vertical facility per 900–1,700 people. Praek Pnov, Chraoy Chongvar and Chbar Ampov have one per 6,000–15,600. 14 of 96 Sangkats have no clinic-vertical facility at all, and 7 have no school.

**Distance from each hex centre to the nearest facility (km)**

| | min | p25 | median | p75 | p95 | max |
|---|---:|---:|---:|---:|---:|---:|
| Clinic vertical | 0.03 | 0.49 | 1.19 | 2.23 | 3.72 | 5.73 |
| School vertical | 0.01 | 0.36 | 0.67 | 1.16 | 1.99 | 3.11 |

241 hexes (about 165,000 people) are more than 2 km from any clinic-vertical facility; 39 hexes (about 6,900 people) are more than 2 km from a school.

**Context layer (`places.csv`, not scored):** 36,824 places. Largest groups: food and drink 8,301, shopping 8,042, services and business 7,997, lifestyle services 2,092, education 1,843, health care 1,768, travel and transportation 1,597 (including 168 fuel stations and 34 airport-related places), lodging 998, community and government 984 (353 government offices). 1,955 of these places are also scored facilities and carry their `facility_id`. 1,221 places (3%) have no Overture category and are grouped as `other`. Each place keeps its specific `type` (745 types; top: coffee shop 1,929, restaurant 1,669, real estate 1,086, beauty salon 991, cafe 918, hotel 709, pharmacy 293, grocery store 296). Overture splits similar things (`coffee_shop` vs `cafe`, `school` vs generic `education`), so a "should I open a cafe here" feature should count both `coffee_shop` and `cafe` as competitors. Overture coverage of markets and informal shops is thin, so treat counts as "mapped online", not complete.

**Missing values:** `name` 2.5%, every other column 0%. No null population.

**Filtering:** 3,228 Overture places matched a health or school category; 109 were dropped as out of scope by name (dental, cosmetic, spa, tutoring, language and driving schools), 1,002 dropped for Overture confidence below 0.5.

**Population source check:** HRSL (Meta, about 2020 base) gives 2.20 million for the same hexes; WorldPop 2025 gives 2.55 million and places more people in the fast-growing outer Khans (for example Praek Pnov 219,000 in WorldPop against about 59,000 in HRSL). WorldPop is used because it is the planned source and the more recent estimate. Changing the source changes the ranking, so mention in the pitch that population is a model estimate.

## Top 5 data problems found and how they were handled

1. **OpenStreetMap download servers refused connections** from the cloud build machine (Overpass and Geofabrik). OSM school and hospital grounds, roads and the city boundary come through Overture Maps instead. `fetch_osm.py` adds OSM points when run from a laptop; the build merges them automatically.
2. **ODC Sangkat layer is from 2015 and cuts long English names** (`Boeng Keng Kang Ti *`). Names repaired from the Khmer ordinal; Khans assigned by location because ODC's district layer has inconsistent codes (two Khans share 1212). The 2019 splits (Boeng Keng Kang, Kamboul Khans) are not reflected.
3. **Broad or noisy categories.** Overture "health_care" and "education" are generic; kept only when the name says clinic, hospital, pharmacy, school or kindergarten (Khmer and English patterns). Dental, cosmetic, tutoring and similar places removed by name.
4. **Duplicates between and within sources.** Merged by distance (< 50 m) plus name similarity (≥ 0.6), and by containment in the matching OSM ground; the `source` column keeps every source that listed the facility.
5. **Edge and size effects.** Facilities just outside the boundary would make edge hexes look underserved, so a 3 km outside ring is used for distances. 18 central Sangkats are smaller than one hex and get no hex; their population is taken straight from the raster instead.

## Known limits

- **Many small private clinics are tagged "hospital" by Overture** (458 hospitals is far more than Phnom Penh's real hospitals). Treat `type` as indicative; scoring uses the vertical (`clinic`).
- Facility coverage is what the internet has mapped. Informal clinics and small public schools without an online listing are missing, so outer Khans may look more underserved than they are.
- WorldPop and HRSL are modelled estimates, not counts, and they disagree on the outer Khans (see above).
- Distances are straight-line, not travel time.
- `land_price_band` is a proxy. The affordability factor has only 10% weight, but do not present it as real price data.
- **Scoring finding:** with the PARENT.md formula, the top 20 gap hexes sit in the dense, well-served centre (median distance to the nearest clinic 0.12 km), because demand (40%) and access (20%) outweigh distance (30%) and nothing measures supply per person. A variant that divides demand by 1 + existing facilities within 1 km puts Chbar Ampov, Chraoy Chongvar, Praek Pnov and Russey Keo on top for clinics, which matches the per-Khan table above. The owner of `04_scoring_ai.md` decides; PARENT.md must change first if the formula changes.
