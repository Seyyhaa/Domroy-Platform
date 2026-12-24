# Domroy data

| Folder | What |
|---|---|
| `domroy-data/` | The data and AI work, frozen on 23 December 2026: pipeline, results, reports, demo. **The gap scores, Top 5, coffee shop and restaurant scores come from here.** |
| `clean/` | The same results in the shape the app uses (contract in `docs/PARENT.md`) |
| `places/` | 66 types of shops and places from open data, with source and licence on each. Added on 24 December, beside the frozen release |
| `odc/` | Map layers from Open Development Cambodia: public schools, NSSF health places, bus lines, piped water, EV charging. Added on 24 December. They never change a score |
| `scripts/` | Builds `clean/` from `domroy-data/final/` |
| `raw/` | Not used. The raw downloads belong in `domroy-data/raw/` |

```bash
python data/scripts/build.py                          # writes data/clean/, needs only Python
pip install -r data/domroy-data/requirements.txt
python data/scripts/validate.py                       # contract, frozen results, reproducibility
```

`python data/scripts/boundaries.py` rebuilds `clean/sangkats.geojson`. It needs the raw downloads (`make raw` in
`data/domroy-data`) and is only needed when the boundaries change. `sangkat_names_km.csv` holds the Khmer Sangkat names from the
Open Development Cambodia commune layer of 2015.

## Rules

- Nothing is scored or fixed by hand in `clean/`. Change the frozen release only for a proven error, then run `build.py`.
- The app, the slides and the pitch use these numbers, and `places/` for the other shop and place types.
