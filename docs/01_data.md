# 01_data.md: Data (child of PARENT.md)

**Owner:** Lean Sokkong

**Status (23 Dec): done and frozen.** The pipeline, results, checks and demo are in `data/domroy-data/`. `data/clean/` holds the same results in the shape the app uses. Change them only for a proven error.

| Result | Value |
|---|---|
| Hexes | 804 (H3 resolution 8) |
| People | 2,558,395 (WorldPop 2025 estimate) |
| Sangkats | 96 in 12 Khans |
| Health places in the city | 765, of which 752 count for coverage. Pharmacies are not included |
| Education places in the city | 1,121, of which 1,079 count for coverage |
| People more than 1 km from a health place | 377,792 (14.8%) |
| Children aged 5 to 17 more than 1 km from a school | 34,660 (5.4%) |
| Businesses | 3,039 coffee shops, 3,730 restaurants, 269 pharmacies |

## Sources
| Source | Use |
|---|---|
| WorldPop 2025, 100 m | people and ages |
| OpenStreetMap (HOT export) | health and education places |
| Overture Maps, release 2026-12-16.0 | places, businesses, city boundary, water |
| Open Development Cambodia | official health and school lists, communes, 2011 land tax value. Five map layers beside the scores: `data/odc/README.md` |

Licences are in `docs/data_dictionary.md`. No live API calls in production.

## Files for the app
| File | Use |
|---|---|
| `data/clean/hexes.json`, `hexes.geojson` | gap layer and the numbers for each hex |
| `data/clean/top5.json` | Top 5 sites with their explanations |
| `data/clean/facilities.csv` | places on the map |
| `data/clean/sangkats.json`, `sangkats.geojson` | Sangkat names, counts and shapes |
| `data/domroy-data/final/areas.json` | 500 m, 1 km and 2 km numbers and the five nearest places per hex |
| `data/domroy-data/final/business_areas.json`, `businesses.csv` | business scores and places |

Columns are in `docs/data_dictionary.md` and `data/domroy-data/README.md`. Limits are in `docs/data_quality.md`.

## Rebuild and check
```bash
python data/scripts/build.py
pip install -r data/domroy-data/requirements.txt
python data/scripts/validate.py
```

## Acceptance tests
- [x] `hexes.json` matches the contract in PARENT.md, with no duplicates
- [x] The frozen results are unchanged and a rebuild gives the same files
- [x] The Top 5 equals the frozen Top 5
- [x] Every file is under 10 MB
- [x] The data dictionary covers every column

## Still open
- A Khmer reader has to approve the Khmer explanations.
- School site 1 (Preaek Ta Sek) is unconfirmed: do the schools near it teach full-time grades?

## Risks
Places come from what is published online or officially, so informal clinics and small schools can be missing. Population is a model estimate. The land band is from 2011 tax values. No open source here has ratings or foot traffic.
