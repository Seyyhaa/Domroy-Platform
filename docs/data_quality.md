# Data quality and EDA

Build of **2026-12-20** (Overture release `2026-12-16.0`). All numbers come from `data/clean/build_report.json`; rebuild and update this page when the data changes.

## Summary

| Item | Value |
|---|---|
| Phnom Penh boundary area | 688.5 km² (OSM relation 2199033) |
| Hexes (H3 res 8, centre inside the city) | 804, covering about 593 km² |
| Population in hexes | **2,200,013** (HRSL). The 2019 census counted about 2.28 million, so the total is in the expected range |
| Hexes with zero population | 40 (river, airport, wetlands, edge cells) |
| Facilities inside the city | 2,055: 1,034 schools, 62 kindergartens, 458 hospitals, 204 clinics, 297 pharmacies |
| Admin units | 12 Khans (Sangkat file not yet available) |
| Sample data | **None.** Every value is from real open data, except the two proxies below |

**Proxies (approximations, flagged in `hexes.json` → `meta.proxy_fields`):**
1. `land_price_band` is a distance-from-centre rule, not real prices.
2. `sangkat_id` holds Khan ids until an Open Development Cambodia Sangkat file is added.

## Quality checks (from training)

| Check | Result |
|---|---|
| Completeness | 100% of facilities have type and coordinates; 97.5% have a name (unnamed ones are OSM school grounds). Status is `unknown` for all: no source publishes opening status here |
| Accuracy | 0 facilities and 0 hex centres outside Phnom Penh (`validate.py`). Facilities up to 3 km outside are used only for distances, so border hexes are not unfairly flagged |
| Consistency | Names whitespace-normalised. 231 duplicate pairs merged (87 by distance under 50 m with similar name, 144 Overture points inside the matching OSM school/hospital ground). Chains keep one row per branch |
| Timeliness | Overture release 2026-12-16, downloaded 2026-12-20; HRSL population is a modelled estimate (base year about 2020). `meta.data_updated` = 2026-12-20 for the app |

## EDA

**Facilities and population per Khan**

| Khan | Population | Clinic vertical | School vertical | People per clinic-vertical facility |
|---|---:|---:|---:|---:|
| Mean Chey | 391,030 | 99 | 95 | 3,950 |
| Pur SenChey | 376,260 | 82 | 140 | 4,589 |
| Chamkar Mon | 257,705 | 174 | 180 | 1,481 |
| Saensokh (Sen Sok) | 251,122 | 148 | 182 | 1,697 |
| Russey Keo | 162,237 | 68 | 67 | 2,386 |
| Chbar Ampov | 151,942 | 30 | 81 | 5,065 |
| Dangkao | 144,685 | 37 | 67 | 3,910 |
| Tuol Kouk | 124,029 | 106 | 123 | 1,170 |
| Doun Penh | 116,095 | 111 | 59 | 1,046 |
| Chraoy Chongvar | 86,514 | 24 | 40 | 3,605 |
| Prampir Meakkakra | 79,754 | 66 | 27 | 1,208 |
| Praek Pnov | 58,630 | 14 | 35 | 4,188 |

The centre (Doun Penh, Tuol Kouk, Prampir Meakkakra, Chamkar Mon) is well served. The outer Khans (Chbar Ampov, Pur SenChey, Praek Pnov, Mean Chey, Dangkao) have three to five times more people per facility.

**Distance from each hex centre to the nearest facility (km)**

| | min | p25 | median | p75 | p95 | max |
|---|---:|---:|---:|---:|---:|---:|
| Clinic vertical | 0.03 | 0.49 | 1.19 | 2.23 | 3.72 | 5.73 |
| School vertical | 0.01 | 0.36 | 0.67 | 1.16 | 1.99 | 3.11 |

241 hexes (about 104,000 people) are more than 2 km from any clinic-vertical facility; 39 hexes (about 2,900 people) are more than 2 km from a school.

**Missing values:** `name` 2.5%, every other column 0%. No null population.

**Filtering:** 3,228 Overture places matched a health or school category; 109 were dropped as out of scope by name (dental, cosmetic, spa, tutoring, language and driving schools), 1,002 dropped for Overture confidence below 0.5.

## Top 5 data problems found and how they were handled

1. **OSM, WorldPop and ODC could not be downloaded from the build machine** (network block). Used Overture Maps (which republishes OSM land use, roads and boundaries) and Meta HRSL population instead. Scripts and instructions to add the original sources are in `data/README.md`; the build switches automatically.
2. **No Sangkat boundaries.** Overture only has Khans (geoBoundaries ADM2, 12 older Khans: Boeng Keng Kang and Kamboul are not separate). Used Khan ids as a clearly labelled fallback.
3. **Broad or noisy categories.** Overture "health_care" and "education" are generic; kept only when the name says clinic, hospital, pharmacy, school or kindergarten (Khmer and English patterns). Dental, cosmetic, tutoring and similar places removed by name.
4. **Duplicates between and within sources.** Merged by distance (< 50 m) plus name similarity (≥ 0.6), and by containment in the matching OSM ground; the `source` column keeps every source that listed the facility.
5. **Edge effects.** Facilities just outside the city boundary would make edge hexes look underserved; a 3 km ring of outside facilities is used for distances and counts only.

## Known limits

- **Many small private clinics are tagged "hospital" by Overture** (458 hospitals is far more than Phnom Penh's real hospitals). Treat `type` as indicative; the vertical (`clinic`) is what scoring uses.
- Facility coverage is what the internet has mapped. Informal clinics and small public schools without an online listing are missing, so outer Khans may look more underserved than they are.
- HRSL and WorldPop are modelled estimates, not counts.
- Distances are straight-line, not travel time.
- `land_price_band` is a proxy (see above). The affordability factor has only 10% weight, but do not present it as real price data.
- **Scoring finding:** with the PARENT.md formula, the highest gap scores fall in the dense centre (Mean Chey, Chamkar Mon, Prampir Meakkakra), even where the nearest clinic is 100–200 m away, because demand (40%) and access (20%) outweigh distance (30%) and nothing measures supply per person. A variant that divides demand by existing facilities within 1 km puts Pur SenChey, Mean Chey, Sen Sok and Dangkao on top, which matches the spot-check in `04_scoring_ai.md`. Owner of `04_scoring_ai.md` to decide; PARENT.md must change first if the formula changes.
