# Data dictionary

The files in `data/clean/` are built by `data/scripts/build.py` from the results frozen on 23 December 2026 in `data/domroy-data/final/`. `validate.py` checks that every column is listed here. The columns of the frozen files are in `data/domroy-data/README.md`.

Health places are clinics, hospitals, doctors and health centres. **Pharmacies are not counted.** Education places are schools and kindergartens. The app calls these two groups the verticals `clinic` and `school`.

## `hexes.json`

`{"meta": {...}, "hexes": [Hex, ...]}`. One Hex per H3 cell (resolution 8, about 0.74 km²) whose centre is in the city.

| Column | Type | Meaning |
|---|---|---|
| `hex_id` | string | H3 cell index, resolution 8 |
| `sangkat_id` | string | Sangkat where most of the hex's people live, `sk-<6-digit commune code>` |
| `population` | integer | Estimated people in the hex in 2025 |
| `nearest_clinic_km`, `nearest_school_km` | number | Straight line from the hex centre to the nearest counted place, including places up to 3 km outside the city |
| `clinic_count_1km`, `school_count_1km` | integer | Counted places within 1 km of the hex centre |
| `newly_reached_clinic` | integer | Residents who would come within 1 km of a health place if one opened at the hex centre, and are not today |
| `newly_reached_school` | integer | The same for children aged 5 to 17 and a school |
| `gap_score_clinic`, `gap_score_school` | integer 0–100 | 100 × newly reached / the most any hex reaches. No weights |
| `land_price_band` | `low`, `mid`, `high`, `no data` | Median 2011 land tax value: under 200, under 750, or above, in USD per m². **Not a market price**, and not used in any score |

`meta` holds `is_sample` (false), `data_updated` (download date), `frozen_at`, `hex_system`, `scoring`, `notes` and `sources`.

`hexes.geojson` has the same records as polygons, plus `lat` and `lon` of the hex centre.

## `top5.json`

`{"meta": {...}, "clinic": [Site × 5], "school": [Site × 5]}`. The five sites are chosen together, so that people reached by one site are not counted again for the next. They are therefore **not** the five highest gap scores, which are often neighbours.

| Column | Type | Meaning |
|---|---|---|
| `rank` | integer | 1 to 5 |
| `hex_id`, `lat`, `lon`, `sangkat`, `khan` | | Hex, its centre and its place names |
| `newly_reached` | integer | People (or children aged 5 to 17) this site adds after the sites ranked above it |
| `newly_reached_running_total` | integer | The sum so far |
| `nearest_now` | object | The nearest counted place today, with `distance_m` |
| `status` | string | `strong`, `sensitive` (the result changes more easily when the data changes) or `unconfirmed` (a fact about the site is still open) |
| `explanation_en`, `explanation_km` | list of strings | Checked explanation sentences. The Khmer is a draft until `meta.khmer_approved_by` is set |

## `facilities.csv`

One row per place in the city.

| Column | Type | Meaning |
|---|---|---|
| `facility_id` | string | Stable id, `h-` for health and `e-` for education |
| `name` | string | Name as published, empty for 110 of 1,886 |
| `type` | string | `clinic`, `hospital`, `doctor`, `health centre`, `school` or `kindergarten` |
| `vertical` | string | `clinic` or `school` |
| `lat`, `lon` | number | WGS84 |
| `source` | string | `osm`, `overture`, `official`, separated by `;` |
| `location` | string | `mapped` (OpenStreetMap), `official list`, `listed` (Overture point) or `placeholder` (a point shared by 10 or more places) |
| `counts_for_coverage` | true/false | false for placeholder locations, which are not used in any distance or score |
| `sangkat_id` | string | Sangkat that contains the place |

## `sangkats.json` and `sangkats.geojson`

96 Sangkats in 12 Khans. The commune layer is older than the 2019 changes, so Boeng Keng Kang and Kamboul are not separate Khans. `sangkats.geojson` holds the shapes, moved to correct an offset of about 530 m in the source and simplified by up to 10 m.

| Column | Type | Meaning |
|---|---|---|
| `sangkat_id` | string | Id used in the other files |
| `name`, `name_km` | string | Romanised and Khmer name |
| `khan` | string | Khan |
| `area_km2` | number | Area |
| `population` | integer | Estimated people in 2025, from the 100 m squares |
| `label_lat`, `label_lon` | number | A point inside the Sangkat for map labels |
| `hex_count` | integer | Hexes assigned to the Sangkat. 21 have none, because they share their hexes with a larger neighbour |
| `clinic_count`, `school_count` | integer | Counted places in the Sangkat |

Only `sangkats.json` has the last two rows.

## Sources and licences

| Source | Used for | Licence |
|---|---|---|
| WorldPop 2025, 100 m, R2025A | people and ages | CC BY 4.0 |
| OpenStreetMap (HOT export, May 2026) | health and education places | ODbL 1.0, © OpenStreetMap contributors |
| Overture Maps, release 2026-12-16.0 | places, city boundary, water | places CDLA-Permissive-2.0 (some Apache-2.0), boundary and water ODbL 1.0 |
| Open Development Cambodia | official health and school lists, communes, 2011 land tax value, and the layers in `data/odc/` | CC BY and CC BY-SA 4.0 |

Links, versions and checksums are in `data/domroy-data/final/sources.json`. Show "© OpenStreetMap contributors", "Overture Maps Foundation", "WorldPop" and "Open Development Cambodia" in the app.
