# Signals for small-business locations (cafe, shop, restaurant)

Domroy has two audiences:
- **Government and private operators** choose locations for schools and clinics. They use the gap scores in `hexes.json`.
- **Small business owners** ask "should I open a cafe here?". This page lists what the open data can and cannot say for them.

## What the data has per place (`data/clean/places.csv`)

Measured on 36,824 places in Phnom Penh (2,847 cafes and coffee shops). Source: Overture Maps Places, release 2026-12-16.0.

| Field | Filled, all places | Filled, cafes | Useful for |
|---|---:|---:|---|
| `type` (specific, 745 values) | 97% | 100% | finding competitors |
| `confidence` | 100% | 100% | dropping doubtful listings |
| `has_social` | 99% | 100% | almost always present, so it tells you little |
| `has_phone` | 90% | 90% | weak signal that a place is established |
| `has_website` | 39% | 19% | weak signal of a larger or more formal business |
| `brand` | 4% | 5% | known chains (Starbucks 39, BROWN 24, Café Amazon 16) |
| `chain_size` (derived from names and brands) | 22% are in a chain of 2 or more | 19% | chain presence |
| Address | 100%, but free text, often a street or a map link | | not used |
| Operating status | under 1% | under 1% | not usable |
| **Rating, reviews, visits, popularity** | **not in any open source we use** | | |

There is no open "famous versus normal" field. Ratings and footfall come from Google, Facebook or phone-location companies, and those are paid or have licences that do not allow this use. **We do not invent popularity.**

## Open-data proxies for how busy a spot is

Each can be computed per hex from files we already have, and each is easy to explain:

| Signal | How to compute | Files |
|---|---|---|
| People nearby | population in the hex plus its 6 neighbours (about 1 km) | `hexes.json` |
| Road traffic proxy | `road_score` (busier road classes weigh more) | `hexes.json` |
| Anchors that bring people | schools, universities, offices, government offices, markets, hospitals and hotels within 1 km | `hex_place_counts.json`, `facilities.csv` |
| Commercial activity | all places within 1 km (a busy street has many listings) | `hex_place_counts.json` |
| Chain presence | big chains (`chain_size` ≥ 5) nearby show the area is already proven for that type | `places.csv` |
| Competition | same-type places within 1 km. For cafes, count both `coffee_shop` and `cafe` | `hex_place_counts.json` |

## Suggested first version: opportunity score for any type

*20 Dec: the plan now calls this the **business suitability score** (`04_scoring_ai.md` section 2). Same weights: potential customers 35, commercial activity proxy 20 (road score and/or all places nearby), demand generators 25 (anchors), competition opportunity 20. The direct competitor count is always shown next to the score.*

```
opportunity(type) = 0.35·people_nearby + 0.25·anchors + 0.20·road_score
                  + 0.20·(1 − competition_share)
```
Normalise each term to 0–1 across the city. `competition_share` is same-type places within 1 km divided by the city's 95th percentile, capped at 1. Show each part next to the score, as for clinics and schools. The weights are a starting point for the team to agree, not a finding.

## Where AI fits

- **Not for the numbers.** The score should stay a transparent formula on open data, so judges and users can check it.
- **Good uses:** turn the factor values into a short plain-language brief in English or Khmer ("Many offices and a university nearby, only 2 cafes within 1 km"). Group the 745 types into the business types users pick. Read listing names to spot chains that the names alone miss. Use a non-Chinese model (hackathon rule) and cache the outputs.
- **Later, with real data:** if business owners share their own sales or footfall, a model could learn which signals predict success. Until then, AI would be guessing.
