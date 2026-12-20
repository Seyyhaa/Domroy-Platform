# data/raw

Downloaded source datasets go here. Fill it with the fetch scripts (see `data/README.md`):

- `overture/` from `fetch_overture.py`
- `population/` from `fetch_population.py` (optional `population/worldpop/*.tif` added by hand)
- `osm/` from `fetch_osm.py` (optional)
- `odc/` and `land_price/` added by hand (optional)

Everything in this folder except this README is ignored by Git. Never edit raw files. Sources, licences and dates are in `docs/data_dictionary.md`.
