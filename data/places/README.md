# Places: every shop and place type from open data

31,416 real places of 66 types, 30,318 of them in Phnom Penh and the rest in a 3 km ring around it. No row is invented, and an unknown value stays empty.

This layer sits beside the frozen release in `data/domroy-data/` and does not change it. The gap scores, the Top 5, and the coffee shop and restaurant scores are the same as before.

```bash
pip install -r data/domroy-data/requirements.txt
cd data/domroy-data && make raw       # Overture places, boundaries, official lists
git checkout raw/inventory.json       # keep the frozen record of the downloads
cd ../places && make raw all          # download the rest, clean, count, test (about 2 minutes)
```

## Files in `final/`

| File | What |
|---|---|
| `places.csv` | one row per place |
| `place_types.json` | the groups and types with English and Khmer names, the number of places, and whether a score is shown |
| `place_areas.json` | for each of the 804 hexes and 500 m, 1 km and 2 km: the count of every type, and the score where there is one. Lists follow the order of `cells` |
| `sources.json` | every source file with link, licence, version, date and checksum |

### `places.csv`

| Column | Meaning |
|---|---|
| `id`, `type`, `name`, `name_en` | the type is an id from `place_types.json` |
| `lat`, `lon`, `in_city`, `hex_id`, `sangkat_id`, `sangkat`, `khan` | location. The Sangkat is empty outside the city, and for 33 places more than 300 m from any published Sangkat |
| `location` | `mapped` (OpenStreetMap), `official list` (Open Development Cambodia) or `listed` (Overture point, can be less exact) |
| `confidence` | Overture's own confidence, empty for other sources |
| `rule` | why the place has this type |
| `brand`, `opening_hours` | only where the source gives them (964 and 847 places in the city) |
| `frozen` | true for places taken unchanged from the frozen release |
| `records`, `sources`, `licences`, `source_ids` | every record merged into this place, with its source and licence |

## Sources

| Source | Places in the city | Licence |
|---|---:|---|
| Overture Maps places, release 2026-12-16 (Meta, Foursquare, Microsoft and others) | 21,887 | CDLA-Permissive-2.0, Apache-2.0 or CC0, per record |
| OpenStreetMap, from the Humanitarian OpenStreetMap Team export of 5 May 2026 and Overture's November 2026 copy | 9,108 | ODbL 1.0 |
| Open Development Cambodia: bus stops 2018, post offices 2018, health and school lists | 597 | CC BY, CC BY 3.0 IGO, CC BY-SA 4.0 |

A place found in two sources counts in both rows. People come from WorldPop 2025 (CC BY 4.0). Because `places.csv` contains OpenStreetMap data, share the file under ODbL and always show "© OpenStreetMap contributors".

## Cleaning steps

115,879 records were read. `reports/clean.json` has the count for every reason.

1. **Area.** Keep the city and 3 km around it, so competitors across the border count.
2. **Frozen places first.** Coffee shops, restaurants, pharmacies, clinics and schools are taken over unchanged.
3. **Remove what is not a usable place:** 65,901 Overture records below 0.5 confidence, 3,748 on a point shared by ten or more places, 333 online pages, adverts and ministries, 1 closed.
4. **One type per place.** The type comes from the category or map tag. A name that clearly says another type wins, so "Queen Spa" filed as a beauty salon becomes a spa. 7,644 records are of a type the app does not offer, and 5,127 have a name too unclear to place.
5. **Merge duplicates.** 1,709 records were merged by distance and name. Branch numbers must match, and two separately mapped places are never merged.

The rules are in `config/`. Records to look at by hand are in `reports/unclear_records.csv` and `reports/type_changed_by_name.csv`.

## Which types get a score

The formula is the frozen one: residents per shop, compared with every other hex. A type is scored only if it is a business, has at least 100 places in the city, has at least 20 named places in OpenStreetMap, and at least 10% of those are also found in Overture. The 10% lies between pharmacies (6%), which the frozen release refuses to score, and coffee shops (17%), which it scores. It is a judgement, not a law. `reports/coverage.csv` has the numbers.

24 types are scored, two of them frozen. The others show counts only, with the reason in `note`.

## Quality and limits

- **Type check:** 200 random new Overture places, judged by name only by Claude, after the rules were final: 159 names fit the type, 28 names do not tell, and 13 say something else. See `reports/sample_check.csv`. No place was visited.
- **Many places are still missing.** Only 17% of named coffee shops and 24% of named restaurants in OpenStreetMap were matched in Overture. Part of that is names written in Khmer in one source and English in the other, which also means some places are counted twice.
- Nobody has checked if a place is still open. Overture marks almost none as closed, and the bus stops and post offices are from 2018.
- 2,121 places have no name, mostly bus stops, parking, ATMs and shops that were mapped without one.
- A "no score" type is not a sign of low demand. The data is just too thin.
- The Khmer type names in `config/place_types.json` are a draft by Claude. A native speaker should check them.
- There are no ratings, visitor numbers, rents or sales in any of these sources.

## Not included, and why

| Data | Reason |
|---|---|
| Newest OpenStreetMap: gyms, offices, craft shops, embassies | Overpass and Geofabrik refuse cloud servers. **Fetch from a laptop:** download `https://download.geofabrik.de/asia/cambodia-latest.osm.pbf`. `src/build.py` needs a small reader for it. This would let gyms be cross-checked, and scored if they pass |
| Foursquare Open Source Places, full set | The public bucket no longer has the data. A part of it comes through Overture |
| Economic Census 2011 and 2022, garment factories, waste | On Open Development Cambodia without a stated licence |
| Phone numbers and e-mail addresses | In Overture, but left out: many belong to private people, and scoring does not need them |
