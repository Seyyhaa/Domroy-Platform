# Domroy data pipeline

Python scripts that turn open data into the files in `data/clean/`. Spec: [`docs/01_data.md`](../docs/01_data.md). Contract: the Hex object in [`docs/PARENT.md`](../docs/PARENT.md).

## Quick start

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r data/requirements.txt

python data/scripts/fetch_overture.py     # Overture Maps: places, OSM land use, roads, boundaries (~20 MB)
python data/scripts/fetch_population.py --worldpop  # WorldPop 2025 (~20 MB) + Meta HRSL fallback
python data/scripts/fetch_odc.py          # Open Development Cambodia Sangkat boundaries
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
| `fetch_population.py` | WorldPop (with `--worldpop`) and Meta/CIESIN HRSL on AWS | `data/raw/population/worldpop/*.tif`, `data/raw/population/hrsl_phnom_penh.tif` |
| `fetch_odc.py` | Open Development Cambodia GeoServer (WFS) | `data/raw/odc/communes.geojson` |
| `fetch_osm.py` | Overpass API (optional) | `data/raw/osm/overpass_facilities.json` |
| `build.py` | `data/raw/**` | `data/clean/*` (including `places.csv`, every place type as a context layer) |
| `validate.py` | `data/clean/*`, `docs/data_dictionary.md` | pass/fail report |

## Adding OpenStreetMap from a laptop (teammates)

The cloud build machine cannot reach the OSM servers, so one teammate runs this once on a normal internet connection:

1. Clone the repo and check out the data branch (or `main` once merged): `git clone https://github.com/Seyyhaa/Domroy-Platform && cd Domroy-Platform`
2. Install Python 3.11+ and the packages: `python -m venv .venv`, then `source .venv/bin/activate` (Windows: `.venv\Scripts\activate`), then `pip install -r data/requirements.txt`
3. Download the base data: `python data/scripts/fetch_overture.py`, `python data/scripts/fetch_population.py --worldpop`, `python data/scripts/fetch_odc.py`
4. Download OSM: `python data/scripts/fetch_osm.py`. It saves `data/raw/osm/overpass_facilities.json` (about 1 minute). If it times out or returns an error 429/504, wait a minute and run it again (Overpass is a shared free server).
   - Browser alternative: run `python data/scripts/fetch_osm.py --print`, paste the query into https://overpass-turbo.eu, press Run, then Export → "raw OSM data", and save the file as `data/raw/osm/overpass_facilities.json`.
5. Rebuild and check: `python data/scripts/build.py`, then `python data/scripts/validate.py --rebuild`. `build_report.json` should show `"osm_overpass": true`, and `facilities.csv` gets rows with `osm` in `source`. OSM points that match an Overture place are merged, not doubled.
6. Commit only `data/clean/` (raw stays local, Git ignores it), push a branch and open a pull request. Mention the OSM download date in the PR.

## Optional files

`build.py` picks these up automatically when they exist. Without them it falls back and says so in `hexes.json` → `meta.proxy_fields`. (Without `odc/communes.geojson` it uses Khan ids; without WorldPop it uses HRSL.)

| Put this in `data/raw/` | Where to get it | What changes |
|---|---|---|
| `osm/overpass_facilities.json` | run `fetch_osm.py` (the Overpass and Geofabrik servers refused connections from the cloud build machine; run it from a laptop), or paste `python data/scripts/fetch_osm.py --print` into https://overpass-turbo.eu and export raw data | OSM points are merged with Overture Places (de-duplicated) |
| `land_price/land_price_bands.csv` | a public land-price source; columns `sangkat_id,band,source,date` with band `low`, `mid` or `high` | `land_price_band` uses real ranges instead of the distance proxy |

After adding any of these, run `build.py` and `validate.py` again and commit the new `data/clean/` files.

## Rules

- `data/raw/` is never edited and never committed. Re-download it with the fetch scripts.
- Every cleaning step is in `build.py`; nothing is fixed by hand in `data/clean/`.
- The Overture release is pinned in `config.py`, so a rebuild gives byte-identical files. Changing the release is a deliberate data update.
- Overture keeps only recent releases on S3 (about two months). If `fetch_overture.py` cannot find `2026-12-16.0`, set `OVERTURE_RELEASE` to a newer release listed at https://docs.overturemaps.org/release/latest/ and rebuild.
