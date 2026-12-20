# Domroy data pipeline

Python scripts that turn open data into the files in `data/clean/`. Spec: [`docs/01_data.md`](../docs/01_data.md). Contract: the Hex object in [`docs/PARENT.md`](../docs/PARENT.md).

## Quick start

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r data/requirements.txt

python data/scripts/fetch_overture.py     # Overture Maps: places, OSM land use, roads, boundaries (~20 MB)
python data/scripts/fetch_population.py   # Meta HRSL population window (~0.5 MB)
python data/scripts/fetch_osm.py          # optional: OSM health/education points via Overpass

python data/scripts/build.py              # writes data/clean/*
python data/scripts/validate.py --rebuild # contract + acceptance tests + reproducibility
```

The build takes a few seconds. `validate.py` exits with code 1 if any check fails.

## What each script does

| Script | Reads | Writes |
|---|---|---|
| `config.py` | | all settings: download window, Overture release, H3 resolution, category maps, road weights |
| `scoring_config.json` | | gap-score weights (PARENT.md section 6), the only place they live |
| `fetch_overture.py` | Overture release `2026-12-16.0` on public S3 | `data/raw/overture/*.parquet`, `manifest.json` |
| `fetch_population.py` | Meta/CIESIN HRSL Cloud-Optimized GeoTIFF on AWS | `data/raw/population/hrsl_phnom_penh.tif` |
| `fetch_osm.py` | Overpass API (optional) | `data/raw/osm/overpass_facilities.json` |
| `build.py` | `data/raw/**` | `data/clean/*` |
| `validate.py` | `data/clean/*`, `docs/data_dictionary.md` | pass/fail report |

## Optional files you add by hand

`build.py` picks these up automatically when they exist. Without them it falls back and says so in `hexes.json` → `meta.proxy_fields`.

| Put this in `data/raw/` | Where to get it | What changes |
|---|---|---|
| `odc/<anything>.geojson` (or `.shp`, `.gpkg`) | Open Development Cambodia, search "commune boundaries" / "Sangkat" for Phnom Penh: https://data.opendevelopmentmekong.net/ | `sangkat_id` becomes real Sangkat ids (`sk-…`) instead of Khan ids (`khan-…`) |
| `population/worldpop/<file>.tif` | WorldPop, Cambodia, 100 m, constrained, UN adjusted: https://hub.worldpop.org/geodata/listing?id=79 | population uses WorldPop instead of HRSL |
| `osm/overpass_facilities.json` | run `fetch_osm.py`, or paste `python data/scripts/fetch_osm.py --print` into https://overpass-turbo.eu and export raw data | OSM points are merged with Overture Places (de-duplicated) |
| `land_price/land_price_bands.csv` | a public land-price source; columns `sangkat_id,band,source,date` with band `low`, `mid` or `high` | `land_price_band` uses real ranges instead of the distance proxy |

After adding any of these, run `build.py` and `validate.py` again and commit the new `data/clean/` files.

## Rules

- `data/raw/` is never edited and never committed. Re-download it with the fetch scripts.
- Every cleaning step is in `build.py`; nothing is fixed by hand in `data/clean/`.
- The Overture release is pinned in `config.py`, so a rebuild gives byte-identical files. Changing the release is a deliberate data update.
- Overture keeps only recent releases on S3 (about two months). If `fetch_overture.py` cannot find `2026-12-16.0`, set `OVERTURE_RELEASE` to a newer release listed at https://docs.overturemaps.org/release/latest/ and rebuild.
