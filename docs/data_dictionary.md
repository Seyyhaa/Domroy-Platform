# Data dictionary

Every file in `data/clean/` is built by `data/scripts/build.py` from `data/raw/`. Data date: **2026-12-20** (Overture release `2026-12-16.0`). `validate.py` checks that every column below is documented here.

## `hexes.json`

`{"meta": {...}, "hexes": [Hex, ...]}`. One Hex per H3 cell (resolution 8, about 0.74 km², edge about 0.53 km) whose centre is inside the Phnom Penh boundary. Sorted by `hex_id`. The backend returns the `hexes` array for `GET /api/hexes`.

| Column | Type | Meaning | Source |
|---|---|---|---|
| `hex_id` | string | H3 cell index, resolution 8. Draw it with `h3-js` `cellToBoundary`, or use `hexes.geojson` | H3 grid over the Phnom Penh boundary (OSM via Overture divisions) |
| `sangkat_id` | string | Sangkat that contains the hex centre: `sk-<6-digit commune code>`, e.g. `sk-120101` = Tonle Basak. Falls back to `khan-<name>` only if the ODC file is missing | Open Development Cambodia commune boundaries (2015) |
| `population` | integer | Estimated people in the hex in 2025 (sum of 100 m cells whose centre is in the hex) | WorldPop 2025, constrained, R2025A |
| `nearest_clinic_km` | number | Straight-line km from the hex centre to the nearest clinic-vertical facility (hospital, clinic, pharmacy), including facilities up to 3 km outside the city | `facilities.csv` + 3 km ring |
| `nearest_school_km` | number | Same for the school vertical (school, kindergarten) | same |
| `clinic_count_1km` | integer | Clinic-vertical facilities within 1 km of the hex centre | same |
| `school_count_1km` | integer | School-vertical facilities within 1 km of the hex centre | same |
| `road_score` | number 0–1 | Class-weighted road km per km² inside the hex, divided by the city's 95th percentile and capped at 1. Weights: motorway/trunk/primary 1.0, secondary 0.8, tertiary 0.6, residential/unclassified/living street 0.4, service 0.2 | OSM roads via Overture transportation |
| `land_price_band` | `low`/`mid`/`high` | **Proxy, not prices.** Distance from Independence Monument: under 4 km `high`, 4–9 km `mid`, over 9 km `low`. Replaced per Sangkat by `land_price_bands.csv` when supplied | derived |
| `gap_score_clinic` | number 0–1 | `0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability` for clinics (PARENT.md section 6; weights in `data/scripts/scoring_config.json`) | derived |
| `gap_score_school` | number 0–1 | Same for schools | derived |

Factor definitions used for the gap scores: demand = population of the hex plus its 6 neighbours (about 1 km), min-max scaled across the city; distance_gap = nearest distance capped at 5 km, divided by 5; access = `road_score`; affordability = low 1, mid 0.5, high 0.

### `meta` (in `hexes.json`)

| Key | Meaning |
|---|---|
| `is_sample` | `false`: this file is built from real open data. A sample file would say `true` |
| `data_updated` | date the raw data was downloaded; show it as "Data updated" in the app |
| `hex_system` | grid used (`H3 resolution 8`) |
| `admin_unit_level` | `sangkat` (or `khan` in the fallback): what `sangkat_id` refers to |
| `proxy_fields` | fields that are approximations, with the method used |
| `scoring` | the weights the gap scores were built with |
| `sources` | each source with release, licence and attribution |

## `hexes.geojson`

The same records as `hexes.json` as a GeoJSON FeatureCollection with hex polygons, ready for MapLibre/Leaflet. Extra properties:

| Column | Type | Meaning |
|---|---|---|
| `lat` | number | Latitude of the hex centre (WGS84) |
| `lon` | number | Longitude of the hex centre (WGS84) |

## `facilities.csv`

One row per de-duplicated facility inside Phnom Penh. UTF-8, names in Khmer and/or English as published.

| Column | Type | Meaning | Source |
|---|---|---|---|
| `facility_id` | string | Stable id `f-<10 hex chars>`, hash of the kept record's source id | derived |
| `name` | string | Name as published (whitespace cleaned). Empty for about 2.5% (unnamed OSM school grounds) | Overture Places / OSM |
| `type` | string | `hospital`, `clinic`, `pharmacy`, `school` or `kindergarten` (see mapping in `config.py`) | category mapping |
| `vertical` | string | `clinic` (hospital, clinic, pharmacy) or `school` (school, kindergarten) | derived from `type` |
| `lat` | number | Latitude, WGS84, 6 decimals | source geometry (centroid for OSM polygons) |
| `lon` | number | Longitude, WGS84, 6 decimals | same |
| `source` | string | Sources that list this facility, `;`-separated: `overture_places`, `osm_landuse` (OSM school/hospital grounds), `osm` (Overpass export) | derived |
| `status` | string | `open`, `closed` or `unknown`. Currently all `unknown`: no source in use publishes status for these places | Overture `operating_status` / OSM lifecycle tags |
| `sangkat_id` | string | Sangkat containing the point | spatial join |

## `places.csv` (context layer)

Every Overture place inside Phnom Penh with confidence 0.5 or more (see `docs/business_location_signals.md` for how to use it for small-business scoring): 36,824 places in 14 groups (food, shops, services, transport, government, lodging and so on). It is a **context layer only**: the clinic and school gap scores never read it. Use it for map overlays, "what is nearby" panels and listing context.

| Column | Type | Meaning | Source |
|---|---|---|---|
| `place_id` | string | Stable id `p-<10 hex chars>`, hash of the Overture id | derived |
| `name` | string | Name as published | Overture Places |
| `group` | string | Top level of the Overture taxonomy: `food_and_drink`, `shopping`, `services_and_business`, `lifestyle_services`, `education`, `health_care`, `travel_and_transportation`, `lodging`, `community_and_government`, `cultural_and_historic`, `sports_and_recreation`, `arts_and_entertainment`, `geographic_entities`, or `other` when Overture gives no taxonomy | Overture `taxonomy.hierarchy[0]` |
| `type` | string | **Specific place type**, the finest level Overture has: `coffee_shop`, `cafe`, `restaurant`, `pharmacy`, `grocery_store`, `bank_or_credit_union`, `gym`, `bakery` and so on (745 values; `unknown` when missing). Use this for "should I open a cafe here?" | Overture `taxonomy.primary` |
| `category` | string | Overture basic category, one level up from `type` (e.g. `type` `chinese_restaurant` → `category` `restaurant`; 215 values) | Overture `basic_category` |
| `lat`, `lon` | number | WGS84, 6 decimals | Overture geometry |
| `sangkat_id` | string | Sangkat containing the place | spatial join |
| `facility_id` | string | Set when this place is one of the scored facilities in `facilities.csv` (after de-duplication); empty otherwise | derived |
| `confidence` | number 0–1 | Overture's confidence that the place exists (all rows ≥ 0.5; median about 0.68) | Overture `confidence` |
| `brand` | string | Brand name when Overture has one (4% of places, e.g. Starbucks, BROWN Coffee and Bakery, Café Amazon) | Overture `brand.names.primary` |
| `chain_size` | integer | Places in Phnom Penh with the same brand, or the same normalised name when there is no brand. 1 = independent. Branch names that differ ("Brown Coffee Preah Norodom") are not merged | derived from `places.csv` |
| `has_website` | true/false | Listing has a website (39%) | Overture `websites` |
| `has_phone` | true/false | Listing has a phone number (90%) | Overture `phones` |
| `has_social` | true/false | Listing has a social media link (99%) | Overture `socials` |

## `place_types.json`

`{"meta": {...}, "types": [{"type", "count", "group", "category"}, ...]}`: every specific type in `places.csv` with its count, largest first. Use it to fill the "choose a business type" list in the UI.

## `hex_place_counts.json`

`{"meta": {...}, "hexes": {"<hex_id>": {"<type>": <count>, ...}, ...}}`: how many places of each specific type are in each hex (sparse: types with 0 are left out). With `hexes.json` population and H3 neighbours, the backend can score any type later, for example demand = population within 1 km, competition = same-type places within 1 km. Context only; the clinic and school gap scores do not use it.

## `sangkats.json` and `sangkats.geojson`

One record per Sangkat: 96 Sangkats from the 2015 ODC commune layer, inside 12 Khans (2015 boundaries, before the 2019 splits that created Boeng Keng Kang and Kamboul Khans). `sangkats.geojson` adds simplified boundaries. Eight English names that ODC cut short with `*` are rebuilt from the Khmer number (e.g. `Boeng Keng Kang Ti *` + `បឹងកេងកងទី ១` → `Boeng Keng Kang Ti Muoy`).

| Column | Type | Meaning |
|---|---|---|
| `sangkat_id` | string | Id used in hexes and facilities |
| `name` | string | English / romanised name |
| `name_km` | string | Khmer name |
| `khan` | string | Khan that contains the Sangkat (geoBoundaries ADM2 names, by location) |
| `level` | string | `khan` or `sangkat` |
| `area_km2` | number | Area inside the Phnom Penh boundary |
| `population` | integer | People in the Sangkat, summed straight from the population raster (so Sangkats smaller than a hex still get a value) |
| `hex_count` | integer | Hexes whose centre is in the Sangkat. 18 small central Sangkats have 0 because they are smaller than one hex |
| `clinic_count` | integer | Clinic-vertical facilities in the unit |
| `school_count` | integer | School-vertical facilities in the unit |
| `place_counts` | object | Number of `places.csv` places per `group` in the Sangkat, e.g. `{"food_and_drink": 120, "shopping": 95}` |
| `label_lat` | number | Latitude of a point inside the unit, for map labels |
| `label_lon` | number | Longitude of that point |

## `build_report.json`

Counts from the last build (filters, de-duplication, totals, distributions). It feeds `docs/data_quality.md`.

## Sources and licences

| Source | Used for | Licence | Attribution to show |
|---|---|---|---|
| Overture Maps Places, release 2026-12-16.0 | clinics, hospitals, pharmacies, schools; all other places in `places.csv` | CDLA Permissive 2.0 | "© Overture Maps Foundation" (places include Meta, Microsoft, Foursquare and other contributors) |
| OpenStreetMap, via Overture base (land use) and transportation themes | school and hospital grounds, roads, Phnom Penh boundary | ODbL 1.0 | "© OpenStreetMap contributors" |
| Open Development Cambodia, commune boundaries 2015 (GeoServer layer `VI_com_2015`) | Sangkat boundaries, names, codes | CC BY-SA 4.0 | "Open Development Cambodia" |
| geoBoundaries ADM2 Cambodia, via Overture divisions | Khan name for each Sangkat | CC BY 4.0 (geoBoundaries); Overture divisions theme is ODbL | "geoBoundaries (Runfola et al. 2020)" |
| WorldPop Cambodia 2025, 100 m, constrained, release R2025A | population (used) | CC BY 4.0 | "WorldPop (www.worldpop.org)" |
| Meta / CIESIN High Resolution Settlement Layer | population (fallback, also downloaded for comparison) | CC BY 4.0 | "Data for Good at Meta and CIESIN" |
| Not yet used: OSM Overpass export (ODbL) | see `data/README.md` | | |

**Licence notes:** `hexes.json`, `hexes.geojson`, `facilities.csv` and `places.csv` (via `sangkat_id`) mix OSM-derived data with other sources, so they are a derived database under ODbL: keep them public under ODbL and show "© OpenStreetMap contributors" wherever the data is displayed. `sangkats.geojson` redistributes ODC boundaries, so it stays under CC BY-SA 4.0 with credit to Open Development Cambodia. The app footer must credit OpenStreetMap, Overture Maps Foundation, WorldPop, Open Development Cambodia and geoBoundaries.
