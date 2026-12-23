# data/clean

Files the backend and frontend use. Committed. Built by `data/scripts/build.py` from the frozen results in `data/domroy-data/final/`. Columns are in `docs/data_dictionary.md`.

| File | What |
|---|---|
| `hexes.json` | `{meta, hexes}`: 804 Hex objects (contract in `docs/PARENT.md`), H3 resolution 8 |
| `hexes.geojson` | the same hexes as polygons for the map |
| `top5.json` | the Top 5 clinic and school sites with their explanations. Use this for recommendations, not the five highest gap scores |
| `facilities.csv` | clinics, hospitals, doctors, health centres, schools and kindergartens in the city |
| `sangkats.json` / `sangkats.geojson` | 96 Sangkats with population and facility counts, and their shapes |

Business scores for coffee shops and restaurants are in `data/domroy-data/final/business_areas.json`, and the places in `businesses.csv` beside it.

Do not edit by hand. Run `python data/scripts/validate.py` after every rebuild.
