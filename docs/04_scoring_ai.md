# 04_scoring_ai.md: Gap score, business suitability, Top-5, explainable AI (child of PARENT.md)

**Owner:** Lean Sokkong · **Delivers by:** formula comparison and decision by end of 23 Dec, module working for the full demo by 24 Dec

**Status (20 Dec):** the baseline formula is computed in the data build (`gap_score_clinic`, `gap_score_school` in `hexes.json`, weights in `data/scripts/scoring_config.json`). On real data it ranks the dense, well-served centre on top. The refined scope replaces "pick one variant" with a comparison of three formulas.

## Goal
Two independent, transparent scoring engines that rank hexes and explain each result:
- **Infrastructure Intelligence:** potential service-gap indicator for **education** and **healthcare**, scored separately (MUST).
- **Business Location Intelligence:** relative suitability for a business type, cafe first (SHOULD).

The **Property Marketplace is not a scoring engine.** It never feeds or changes these scores.

## Inputs (confirm each exists and inspect its schema first)
`hexes.json`, `sangkats.json`, `facilities.csv`, `places.csv`, `place_types.json`, `hex_place_counts.json`. If one is missing, record its exact filename and stop the dependent analysis. Do not substitute another source silently.

## 1. Infrastructure gap score

### Service categories
- **Education:** schools and kindergartens.
- **Healthcare:** **combined clinic + hospital count**, because small private clinics are often tagged as hospitals. **Pharmacies are excluded** (not equivalent to a clinic or hospital).

### Three formulas to compare
Normalize every factor to 0–1 so that **higher always means a larger potential gap**.

| # | Formula | Notes |
|---|---|---|
| A | **Existing baseline:** `0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability` | Reproduce the current spec exactly and write down what a high score means. On real data the top 20 clinic hexes have a median nearest-clinic distance of 0.12 km. |
| B | **Demand-to-supply:** `D_h / (1 + F_1km,h)` then min-max 0–1 | Easy to explain. Can over-rank sparse areas if `D` is badly designed. Ignores capacity, quality and real catchments. With WorldPop and clinic-vertical counts it ranked Chbar Ampov, Chraoy Chongvar, Praek Pnov and Russey Keo top (to re-run with pharmacies excluded). |
| C | **Weighted multi-factor:** `0.30·P + 0.30·S + 0.25·D + 0.15·E` | P = population demand, S = facility shortage, D = distance disadvantage, E = population exposure (people with poor nearby coverage). **Weights are provisional hypotheses.** Check whether P and E double-count the same signal. |

Factor definitions for A (unchanged):
| Factor | Definition | Normalization |
|---|---|---|
| demand | population in hex and neighbours within 1 km | min-max 0–1 |
| distance_gap | distance to nearest facility of the category | capped (e.g. 5 km), then 0–1 |
| access | road score within reach | 0–1 |
| affordability | inverse of land price band (estimate) | low=1, mid=0.5, high=0 |

### Comparison report (write to `docs/scoring_comparison.md`)
For each formula and each category:
- Top-5 hexagons (with Sangkat and Khan names)
- **Top-5 overlap** between formulas
- Whether the top is dominated by central or outer areas
- **Geographic sanity check** for Chbar Ampov, Chraoy Chongvar, Praek Pnov, Russey Keo and the centre. Do not assume outer areas must win; check the population and facility evidence behind each.
- Whether high scores are backed by understandable factor values
- Sensitivity to the radius (1 km vs 2 km) and to ±10% on each weight

The team lead picks one formula by **end of 23 Dec**. Record it in PARENT.md section 6 first, then here, then `scoring_config.json`, then rebuild.

The 1 km radius is a **proximity proxy**, not walking distance or travel time. Rivers and bridges matter in Chbar Ampov and Chraoy Chongvar.

### Output per category
Map across all 804 hexes; ranked Top-5; population and nearby-facility counts for each selected hex; factor values; short evidence-based explanation; limitations note. Label: **"potential service-gap indicator"**.

## 2. Business suitability score (cafe first, SHOULD)
**Relative location suitability**, not success probability, not revenue.

| Factor | Provisional weight | Definition |
|---|---|---|
| Potential customers (P) | 35% | population within the proximity area (hex + 6 neighbours, about 1 km) |
| Commercial activity proxy (R) | 20% | `road_score` and/or count of all places within 1 km. **Named as a proxy, never "traffic".** |
| Demand generators (D) | 25% | schools, universities, offices, markets, hotels and similar within 1 km |
| Competition opportunity (C) | 20% | higher when fewer direct competitors; e.g. `1 − min(1, competitors_1km / city_p95)` |

`suitability = 0.35·P + 0.20·R + 0.25·D + 0.20·C` (all 0–1, higher = more suitable). **Weights are provisional.**

**Competition rules**
- **Direct competitors = `cafe` + `coffee_shop`** (one group in the config file).
- Restaurants, bakeries and bubble-tea shops are **not** direct competitors. Indirect competitors only as a separate, explained factor.
- **Always return and show the direct competitor count** next to the score. Many cafes can mean competition *or* a proven cluster, so the user sees the number.
- Test whether "fewer competitors is better" gives sensible results in known cafe clusters; write down what you find.

**Category mapping:** document which of the 745 source types map to cafe, schools and universities, offices, markets, hotels and other demand generators. Keep the original type field.

Output: ranked hexes, customers, demand generators, competitor count, commercial-activity proxy with its definition, score, strongest positive and negative factor.

## 3. Rules for both engines
- **Deterministic.** Same inputs always give the same ranking. Ties: full-precision score (desc), then population (desc), then H3 id (asc). Round only for display.
```python
ranked = sorted(hexes, key=lambda x: (-x["score"], -x["population"], x["h3_id"]))
```
- Every result returns its factor values.
- Open data only. **No pay-to-rank:** listings or payments never touch a score.
- No ratings, reviews, pedestrian counts, traffic counts or footfall exist. Never claim them.

### Edge cases
| Case | Behaviour |
|---|---|
| Zero population | demand component set to a defined zero or "unavailable"; document which |
| Zero nearby facilities | maximum shortage only if the factor definition supports it |
| Zero competitors | no competition penalty |
| Missing factor | handled explicitly; never silently replaced with zero |
| Tied scores | deterministic tie-break above |
| No property matches | "No matching active listings" (marketplace, not scoring) |
| Unverified listing | never labelled verified |
| Inactive listing | excluded from search |

## 4. Top-5 rules
- Rank per category with the tie-break above.
- For display, avoid five adjacent hexes: merge neighbouring high hexes into zones, then pick the top 5 zones. Formula comparison uses raw top-5 hexes.
- Return: zone id, centre, score, factor breakdown, explanation.
- Listings are a separate panel for the selected area. They never re-order the Top-5.

## 5. Explainable AI
**AI explains results; it never calculates or invents them.**
1. Scoring code computes scores, ranks and factor values.
2. Build a structured **evidence object**, for example:
```json
{ "engine": "infrastructure", "category": "healthcare", "h3_id": "...",
  "sangkat": "...", "khan": "...", "rank": 1, "score": 0.81,
  "factors": { "population_demand": 0.92, "facility_shortage": 0.88 },
  "raw": { "population_1km": 41200, "health_facilities_1km": 0, "nearest_health_km": 3.4 },
  "caveats": ["1 km is a proximity proxy", "clinic/hospital labels combined"] }
```
3. Send the evidence plus a constrained prompt to the LLM: use only these values, 2–3 sentences, no new numbers.
4. Validate the reply (length, no numbers that are not in the evidence). On failure, timeout or no key, use the **deterministic template**, e.g. "Ranks #1 for healthcare: about 41,200 people within 1 km and no clinic or hospital within 1 km (nearest 3.4 km)."

The LLM must not invent facility capacity, travel times, traffic, footfall, revenue or success odds, property prices, availability or verification status. Marketplace facts come only from listing records.

**Configuration:** `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_BASE_URL` in env vars. `LLM_PROVIDER` must be in an **allowlist of non-Chinese providers** (hackathon rule); anything else falls back to the template. Never commit keys or `.env`. Cache outputs per evidence object.

The deterministic template is MUST (it is the reason text). The LLM layer is SHOULD.

## Clustering and Simulate (SHOULD)
- Group adjacent high-gap hexes (connected components) into "white space" pockets; explain in one sentence.
- Simulate: add a facility pin, recompute distance and shortage for hexes within 3 km, show the change in exposed population.

## Honest framing for judges
"Explainable multi-criteria scoring on open data, compared across three formulas, with AI only writing the explanation." Do not oversell as deep learning or prediction.

## Acceptance tests
- [ ] All six input files confirmed and schemas inspected (or missing ones recorded)
- [ ] Same inputs always give the same ranking; tie-break follows score, population, H3 id
- [ ] Scores between 0 and 1; weights sum to 1
- [ ] Three formulas compared in `docs/scoring_comparison.md` with top-5 lists, overlap, sanity check and sensitivity
- [ ] Formula decision recorded in PARENT.md section 6 by end of 23 Dec
- [ ] Healthcare uses combined clinic + hospital count; pharmacies excluded
- [ ] Education and healthcare scored separately
- [ ] Every result includes its factor breakdown
- [ ] Edge cases in the table have tests
- [ ] Cafe: `cafe` + `coffee_shop` are the direct competitors and the count is returned (if built)
- [ ] Explanation falls back to the template when the LLM is off or returns invalid text
- [ ] A provider outside the allowlist is refused
- [ ] No output mentions ratings, reviews, traffic or footfall as data we have

## Agent prompt template
> Implement `<function>` in TypeScript or Python per section `<n>` of 04_scoring_ai.md. Write tests first using these examples: `<tiny hand-computed sample>`, including the edge cases table. Return the factor breakdown with each score. Use the deterministic tie-break.

## Risks
| Risk | Mitigation |
|---|---|
| Baseline direction unclear (rewards the centre) | define the meaning and direction of every factor; compare formulas |
| Demand/supply over-ranks sparse areas | inspect top-ranked areas; compare with formula C |
| 1 km is not real access | call it a proximity proxy |
| Noisy clinic/hospital labels | combined health count |
| Duplicates inflate counts | duplicate-risk checks in `01_data.md`, keep provenance |
| Weights look arbitrary | mark provisional, show sensitivity |
| LLM hallucination | structured evidence, validation, deterministic fallback |
| Missing informal facilities make outer areas look worse | say so; allow reports |
