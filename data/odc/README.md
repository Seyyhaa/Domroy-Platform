# Open Development Cambodia layers

Six datasets from [Open Development Cambodia](https://data.opendevelopmentmekong.net) (ODC), cleaned into five map layers and one record per hexagon. They sit beside the frozen release in `data/domroy-data/`. **No score and no Top 5 uses them.**

```bash
pip install -r data/domroy-data/requirements.txt
cd data/odc && make raw build test     # download, clean, test
cd ../domroy-data && make raw          # only for the next step
git checkout raw/inventory.json        # keep the frozen record of the downloads
cd ../odc && make effect               # what would change in the scores
```

## The layers in `final/`

| Layer | In the city | Year | Licence | What it adds |
|---|---:|---|---|---|
| `public_schools` | 351 schools, 229,737 pupils | 2014, or 2012 for 112 schools | CC BY | pupils, classes and teachers, so an area shows how full its public schools are |
| `insured_health` | 79 | July 2019 | CC BY-SA | hospitals, health centres and clinics with a National Social Security Fund (NSSF) agreement for health care |
| `bus_lines` | 17 | 2018 | CC BY | city bus lines with start, end and how often they run |
| `piped_water` | 1 area | 2017 | CC BY-SA 4.0 | the area served by the Phnom Penh Water Supply Authority |
| `ev_charging` | 41 | 2025 | CC BY-SA | plug type and opening hours |

The sixth dataset, schools in the 2013 flood area (CC BY-SA 4.0), marks 16 of the public schools with `flood_2013`.

`layers.json` has the name, year, limit, source and licence of every layer. Every feature carries its own `source`, `licence` and `year`. `areas.json` has one record for each of the 804 hexagons, counted within 500 m, 1 km and 2 km of its centre.

## Cleaning

- Schools: the 2012 and 2014 lists hold the same 352 schools. Where 2014 has no pupils or classes, the 2012 figures are used and `year` says so. One school lies outside the city.
- Health: 6 of 79 places stand on the middle of a village or commune in the source. They are marked `approximate` and are not counted around a hexagon. Three spelling mistakes in the English names are fixed ("Clinin", "Manternity", "Matnertiy"). Phone numbers are left out.
- Water: the source also has the plan for 2020. It is left out, because it is a plan.
- Positions: the points and bus lines were compared with OpenStreetMap. 91% of the bus route points lie within 30 m of a main road, and half of the public primary schools are within 35 m of a school we already knew. The ODC commune boundaries are about 530 m off, but these layers are not. The water area could not be checked this way.

## What the official lists say about the scores

`src/effect.py` first finds the frozen Top 5 again, then counts the official places too (`reports/score_effect.json`).

| | Clinics | Schools |
|---|---|---|
| Official places more than 1 km from any place in the frozen data | 5 | 12 records at 7 sites |
| Beyond 1 km now | 377,792 people (14.8%) | 34,660 children (5.4%) |
| Beyond 1 km with the official lists | 357,469 people (14.0%) | 28,825 children (4.5%) |
| Top 5 | **all five stay, with the same numbers** | four stay. Kantaok (number 5) is replaced by Ponhea Pon |

Kantaok depends on one record: a preschool with 17 pupils, 825 m away. With it, Kantaok reaches 464 children instead of 1,031. Without the preschools **all five school sites stay too**, and Kantaok reaches 1,029. So the official lists support both Top 5s, and it is worth checking at Kantaok if that preschool is still open. The frozen release stays as it is until the team decides.

## Limits

- The figures are old: schools 2012 to 2014, water 2017, buses 2018, insurance 2019. They describe the area and do not prove what is there today.
- Private schools are not in the school list, so "pupils per class" is about public primary schools only.
- Counts near the city border miss places on the other side.
- ODC writes some licences without a version ("CC-BY", "CC-BY-SA"). They are copied as written.

## Looked at and left out

The ODC catalogue had 614 datasets about Cambodia on 24 December 2026.

| Dataset | Reason |
|---|---|
| Poverty rate by commune, 2015 | 75% of the Sangkats are below 1.4%, so it says little inside the city, and it could label an area as poor |
| Vulnerability to climate hazards, 2014 to 2022 | One index per commune that is made to compare the whole country. It is not a flood map |
| Economic census 2011 and 2022, population census 1998 and 2008, waste in Phnom Penh | No licence is given |
| Primary schools and health centres in 2023 (budget and performance) | None of them are in Phnom Penh |
| Population census 2019, public education 2015 to 2022 | Numbers for whole provinces only |
| Poor households, rounds 4 and 5, 2010 and 2011 | They cover other provinces |
| Commune database 2011 | Mostly farming figures |
| Water supply master plan 2015 to 2021, population density 2008 | No clear licence |
| 5G service | Its licence does not allow commercial use |
| Public universities, religion sites, roads | Already in our data from newer sources |
| Small business directory | Has phone numbers and e-mail addresses, and no positions |
| Building footprints | Only linked to a Google Drive file |
