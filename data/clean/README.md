# data/clean

Cleaned output files that the backend and frontend use. These **are** committed. Built by `data/scripts/build.py`; see `data/README.md` to rebuild and `docs/data_dictionary.md` for every column.

| File | What |
|---|---|
| `hexes.json` | `{meta, hexes}`: Hex objects (contract in `docs/PARENT.md`), H3 resolution 8 |
| `hexes.geojson` | same hexes as polygons for the map |
| `facilities.csv` | de-duplicated clinics, hospitals, pharmacies, schools, kindergartens (scored) |
| `places.csv` | every place with its specific `type` (cafe, restaurant, pharmacy, bank, ...), context only, not scored |
| `place_types.json` | all 745 specific types with counts |
| `hex_place_counts.json` | count of each type per hex, for scoring any business type later |
| `sangkats.json` / `sangkats.geojson` | 96 Sangkats (ODC 2015 boundaries) with population and facility counts |
| `build_report.json` | counts used in `docs/data_quality.md` |

Do not edit by hand. `meta.is_sample` says whether a file is sample data; `meta.proxy_fields` lists approximated fields. Run `python data/scripts/validate.py` after every rebuild.
