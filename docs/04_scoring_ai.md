# 04_scoring_ai.md: Gap score, Top-5, clustering, AI (child of PARENT.md)

**Owner:** Lean Sokkong · **Delivers by:** formula frozen 21 Dec, module working at B (22 Dec)

## Goal
A transparent scoring module that ranks hexes and explains each result, plus optional light AI features.

## Formula (single definition from PARENT.md)
`gap_score = 0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability`

| Factor | Definition | Normalization |
|---|---|---|
| demand | population in hex and neighbours within 1 km | min-max 0–1 across Phnom Penh |
| distance_gap | distance to nearest facility of the chosen vertical | capped (e.g. 5 km), then 0–1 |
| access | road score within reach | 0–1 |
| affordability | inverse of land price band | low=1, mid=0.5, high=0 |

Weights in one config file. Output per hex: factor values, final score, and a plain-language reason.

## Top-5 rules
- Rank by gap_score per vertical.
- Avoid five adjacent hexes: merge neighbouring high hexes into zones, then pick the top 5 zones.
- Return: zone id, centre, score, factor breakdown, reason text.
- Listings never change the gap score. Listing match is a separate step: listings inside the zone are sorted by price fit and size fit, and labelled.

## Clustering (SHOULD)
Group adjacent high-gap hexes (for example DBSCAN or simple connected components) to find "white space" pockets. Keep it simple and explain it in one sentence.

## Simulate (SHOULD)
Add a pin of the chosen vertical, then recompute distance_gap for hexes within 3 km and show the change in uncovered population.

## LLM briefs (COULD)
Turn factor values into a short English/Khmer explanation. Use a non-Chinese model. Cache outputs. The score must never depend on the LLM.

## Honest framing for judges
"Explainable multi-criteria scoring plus spatial clustering on open data." Do not oversell as deep learning.

## Acceptance tests
- [ ] Same inputs always give the same ranking
- [ ] Scores between 0 and 1; weights sum to 1
- [ ] Sensitivity check: changing a weight by 10% shows how the ranking moves (document it)
- [ ] Top-5 zones are not all neighbours
- [ ] Spot-check 3 zones against local knowledge (is Sen Sok or Dangkao reasonably flagged?)
- [ ] Every result includes its factor breakdown

## Agent prompt template
> Implement `<function>` in TypeScript or Python per the formula in 04_scoring_ai.md. Write tests first using these examples: `<tiny hand-computed sample>`. Return factor breakdown with each score.

## Risks
Weights look arbitrary. Mitigation: document why, show sensitivity, let users adjust weights in the UI later.
