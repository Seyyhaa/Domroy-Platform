# 04_scoring_ai.md: Gap score, Top-5, clustering, AI (child of PARENT.md)

**Owner:** Lean Sokkong · **Delivers by:** formula frozen 21 Dec, module working at B (22 Dec)

**Status (20 Dec):** the current formula is computed in the data build (`gap_score_clinic`, `gap_score_school` in `hexes.json`, weights in `data/scripts/scoring_config.json`). On real data it ranks the wrong places on top (see below). **Decision needed by 21 Dec.**

## Goal
A transparent scoring module that ranks hexes and explains each result, for two audiences: the **gap score** for clinics and schools (core) and an **opportunity score** for small businesses such as cafes (second feature, proposed).

## Formula (single definition from PARENT.md)
`gap_score = 0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability`

| Factor | Definition | Normalization |
|---|---|---|
| demand | population in hex and neighbours within 1 km | min-max 0–1 across Phnom Penh |
| distance_gap | distance to nearest facility of the chosen vertical | capped (e.g. 5 km), then 0–1 |
| access | road score within reach | 0–1 |
| affordability | inverse of land price band | low=1, mid=0.5, high=0 |

Weights in one config file. Output per hex: factor values, final score, and a plain-language reason.

Note: `affordability` uses `land_price_band`, which is still a distance-from-centre estimate. Say so in the UI until real ranges are added.

## Finding on real data and recommended change (pending decision)
With the formula above, the top 20 clinic hexes sit in the dense, well-served centre (median distance to the nearest clinic 0.12 km). Demand (40%) and access (20%) outweigh distance (30%), and nothing measures supply per person.

**Recommended:** swap `demand` for underserved demand:
```
demand_underserved = demand / (1 + facilities of the vertical within 1 km)   then min-max 0–1
```
Result with WorldPop 2025: Chbar Ampov, Chraoy Chongvar, Praek Pnov and Russey Keo rank top for clinics. This matches the per-Khan table in `docs/data_quality.md` (Praek Pnov has one clinic-vertical facility per 15,600 people; Chamkar Mon has one per 900).

The team lead decides. If accepted: update PARENT.md section 6 first, then this file, then `scoring_config.json` and rebuild. Keep weights unchanged so only one thing moves.

## Opportunity score for small businesses (proposed, SHOULD)
Answers "should I open a cafe here?" for any place type. Signals and draft formula are in `docs/business_location_signals.md`:
```
opportunity(type) = 0.35·people_nearby + 0.25·anchors + 0.20·road_score + 0.20·(1 − competition_share)
```
- Inputs: `hexes.json` (population, road score), `hex_place_counts.json` (anchors, competitors, all places), `places.csv` (chains).
- **Type groups:** `cafe` and `coffee_shop` count together as one type and as competitors of each other. Keep groups in one config file.
- Return the factor values with each score, like the gap score.
- **No ratings, reviews, visits or foot-traffic data exist** in any open source we use. Never claim them; name the proxies as proxies (for example "road traffic proxy").

## Top-5 rules
- Rank by gap_score per vertical.
- Avoid five adjacent hexes: merge neighbouring high hexes into zones, then pick the top 5 zones.
- Return: zone id, centre, score, factor breakdown, reason text.
- Listings never change the gap score. Listing match is a separate step: listings inside the zone are sorted by price fit and size fit, and labelled.

## Clustering (SHOULD)
Group adjacent high-gap hexes (for example DBSCAN or simple connected components) to find "white space" pockets. Keep it simple and explain it in one sentence.

## Simulate (SHOULD)
Add a pin of the chosen vertical, then recompute distance_gap for hexes within 3 km and show the change in uncovered population.

## Where AI fits
**AI explains scores; it never computes them.** Scores stay transparent formulas on open data so judges and users can check them.
- LLM briefs (COULD): turn factor values into a short English/Khmer reason ("Many offices and a university nearby, only 2 cafes within 1 km"). Use a non-Chinese model. Cache outputs.
- Helpers: group the 745 place types into the business types users pick; spot chains that names alone miss.
- Later, only with real sales or footfall shared by business owners, a model could learn which signals predict success. Until then AI would be guessing.

## Honest framing for judges
"Explainable multi-criteria scoring plus spatial clustering on open data." Do not oversell as deep learning.

## Acceptance tests
- [ ] Same inputs always give the same ranking
- [ ] Scores between 0 and 1; weights sum to 1
- [ ] Sensitivity check: changing a weight by 10% shows how the ranking moves (document it)
- [ ] Top-5 zones are not all neighbours
- [ ] Spot-check 3 zones against local knowledge and the per-Khan table (outer Khans such as Praek Pnov should rank above the centre for clinics)
- [ ] Every result includes its factor breakdown
- [ ] Formula decision (current vs underserved) recorded in PARENT.md section 6
- [ ] Opportunity score: `cafe` and `coffee_shop` counted together as competitors (if Business finder is built)
- [ ] No output or text mentions ratings, reviews or foot traffic as data we have

## Agent prompt template
> Implement `<function>` in TypeScript or Python per the formula in 04_scoring_ai.md. Write tests first using these examples: `<tiny hand-computed sample>`. Return factor breakdown with each score.

## Risks
Weights look arbitrary. Mitigation: document why, show sensitivity, let users adjust weights in the UI later. Missing informal facilities make outer areas look more underserved; say so and allow reports. Land price is an estimate until real ranges arrive.
