# Domroy data

Open-data pipeline for clinic and school coverage in Phnom Penh.

    pip install -r requirements.txt
    make raw       # download sources, write raw/inventory.json
    make audit     # measure them, write reports/audit.json
    make           # clean, build cells, run Gate 1 checks and tests

Settings are in config/settings.json, type rules in config/type_rules.json. Raw files are never edited.

## Output files (final/)

**facilities.csv**: one row per place, including a 3 km ring outside the city.

| Column | Meaning |
| --- | --- |
| service, type | health (clinic, hospital, doctor, health centre) or education (school, kindergarten) |
| lat, lon, sangkat, khan, com_code | location; the last three are empty outside the city |
| location | mapped (OpenStreetMap), official list, listed (Overture point), placeholder (point shared by 10 or more places) |
| counts_for_coverage | false for placeholder locations |
| confidence | Overture's own confidence, empty for other sources |
| rule | why the type was chosen |
| records, sources, source_ids | the raw records merged into this place |

**cells.geojson**: one H3 resolution 8 cell per feature.

| Column | Meaning |
| --- | --- |
| people, children_5_17 | WorldPop 2025 estimate; ages 15 to 17 are three fifths of the 15 to 19 group |
| health_beyond_1000m | people farther than 1 km (straight line) from a counted health place; also 500 and 2000 |
| education_beyond_1000m | the same for children aged 5 to 17 |
| health_nearest_m, health_within_1000m | nearest place to the cell centre, and how many within 1 km |
| land_tax_value_2011, land_band | median 2011 tax value in USD per m2; low under 200, mid under 750, high above. Not a market price |

**facility_shapes.parquet** and **squares.parquet** hold the shapes and 100 m squares that scoring uses.
**sources.json** lists every source with its licence.

## Site ranking

`src/score.py` writes **top5.json**: ranks 1 to 5 and five reserves for each service, with the people each site
newly reaches, the nearest place now, and stability tests. `src/verify.py` recounts every number with separate code.
`reports/site_check.csv` is the sheet for the hand check on a map.

A site is labelled **strong** when it (or a site within 1 km) stays in the Top 5 in at least 80% of 200 runs with
10% of places removed at random, and also when every unclear or placeholder record is counted as a real place.
The Meta population map is reported but not used for the label, because `src/census_check.py` shows it follows the
2008 census and misses the growth of the outer Sangkats.

**areas.json** has one record per map area with the score, people, competitors within 500 m, 1 km and 2 km, and the five
nearest places. Score = 100 x people newly reached / the most any area reaches. The app looks up the cell that was tapped.

## Business types

`src/business.py` writes **businesses.csv** (coffee shops, restaurants, pharmacies from Overture) and
**business_areas.json**, one record per map area with, for 500 m, 1 km and 2 km:

| Field | Meaning |
| --- | --- |
| people_within | residents within the radius, straight line |
| competitors | places of the same type found in the open data; the real number can be higher |
| residents_per_shop | people_within / (competitors + 1); the +1 is the user's own shop |
| room_score | share of areas, 0 to 100, that this area beats on residents_per_shop |
| demand_score | the same for people_within |
| room_steady | true when counting lower-confidence records moves room_score by 10 points or less |
| nearest | the eight nearest places, with id, name, position and distance |

Scores are empty where fewer than 1,000 people live within the radius. Pharmacies have no room_score because
too many are missing from the open data. The scores do not know rent, visitors, office workers, traffic or sales.
`config/business_types.json` holds the rules and `reports/business.json` the checks.

## Demo

`python demo/build.py` packs the final data into `demo/site`. The page scores the exact spot tapped with the same formulas, and `python demo/check.py` opens the page in Chrome and
compares it with the files. The listings are invented examples (`demo/listings.json`). `demo/roads.parquet` holds the main
roads from Overture Maps, used only as map background. The page asks Claude for the explanation; in the team's own app this
call belongs on the server, with the same facts, rules and number check.

## Freeze

Data, settings, code and scores were frozen on 23 December 2026 (git tag `freeze-2026-12-23`). `final/run_info.json` holds the
code version, package versions, settings and a checksum for every file. `python src/freeze.py --check` confirms nothing changed.

## Explanations

`src/explain.py` writes **explanations.json**: a text for each Top 5 site in English and Khmer, with the fact behind every
sentence. An AI model wrote the wording in `config/explanations.json`; the script fills in the numbers from `top5.json`.
`tests/test_explanations.py` checks the numbers, names and certainty again. The Khmer is a draft until `khmer_approved_by` is set.

## In this repository

This folder is a copy of the frozen release. The raw downloads (110 MB) are left out, as the repository keeps raw data out of Git.
`raw/inventory.json` lists each source with its link and checksum, and `make raw` downloads them again. Without them,
`python src/freeze.py --check` names the raw files as changed, and the tests that read raw files fail. The commit and tag named
in `final/run_info.json` belong to the original working copy, not to this repository.
