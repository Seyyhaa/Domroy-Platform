# 04_scoring_ai.md: Scores, Top 5 and AI (child of PARENT.md)

**Owner:** Lean Sokkong

**Status (23 Dec): decided, computed and frozen.** The results are in `data/domroy-data/final/`. The backend reads them and does not calculate scores again.

## 1. Gap score for clinics and schools
The team lead chose **newly reached people** on 22 December, in place of the earlier weighted formulas.

- **Newly reached** = people who would come within 1 km of a place if one opened at the hex centre, and are not today.
- `gap_score = 100 × newly reached / the most any hex reaches`. There are no weights.
- Clinics count all residents. Schools count children aged 5 to 17. The two are scored separately.
- Health places are clinics, hospitals, doctors and health centres. **Pharmacies are not counted.**
- Call it a **potential service-gap indicator**, not a measure of unmet need.

The earlier weighted formula put the well-served centre on top, because nothing in it measured who is left out.

## 2. Top 5
The five sites are chosen **together**: the first reaches the most people, and each next one adds the most people not yet reached. Nobody is counted twice.

**Do not build the Top 5 by sorting hexes by gap score.** Neighbouring hexes reach the same people. Use `data/clean/top5.json`.

| Rank | Clinic site | People | Status | School site | Children | Status |
|---|---|---:|---|---|---:|---|
| 1 | Preaek Ta Sek | 14,104 | strong | Preaek Ta Sek | 3,448 | unconfirmed |
| 2 | Kouk Roka | 11,541 | strong | Ponsang | 1,325 | strong |
| 3 | Ponhea Pon | 10,802 | strong | Bak Kaeng | 1,258 | strong |
| 4 | Svay Pak | 10,606 | strong | Kaoh Dach | 1,060 | sensitive |
| 5 | Preaek Lieb | 9,379 | sensitive | Kantaok | 1,031 | sensitive |
| | **Together** | **56,432** | | **Together** | **8,122** | |

The clinic sites reach 14.9% of the people now beyond 1 km, and the school sites 23.4% of the children.

- **Checked:** an exact search finds the same five sites, and separate code recounts every number.
- **strong** means the site stays in the Top 5 in at least 80% of 200 runs with 10% of places removed, and also when unclear records count as real.
- **Depends on the radius:** with 500 m or 2 km most sites change. Say so when asked.
- 1 km is a straight line, not walking distance or travel time.

## 3. Business score (SHOULD)
For coffee shops and restaurants, from `data/domroy-data/final/business_areas.json`. Details are in `docs/business_location_signals.md`.

- `room_score` (0 to 100): share of hexes this hex beats on residents per shop, counting the user's own shop.
- `demand_score` (0 to 100): the same for residents nearby.
- **Always show the competitor count** next to the score.
- Pharmacies have no room_score, because too many are missing from the open data.
- It is relative, never a chance of success or a sales estimate.

## 4. Rules for every score
- The same data always gives the same result.
- Open data only. **No pay-to-rank:** listings and payments never change a score or the order of the Top 5.
- Never claim ratings, reviews, visits or traffic. The data has none.
- A missing value stays "no data". It never becomes zero.

## 5. AI
**AI explains results. It never calculates or invents them.**

- The Top 5 explanations are ready in English and Khmer in `top5.json`, and every number in them is checked against the results. The Khmer is a draft until a Khmer reader approves it.
- For any other hex, send the model only that hex's numbers, ask for two or three sentences, and reject a reply with a number that is not in them. If the model is off or fails, use a fixed template, for example: "A new clinic here would bring about 9,379 more people within 1 km of a clinic or hospital."
- The model must not invent capacity, travel time, traffic, revenue, prices or availability. Facts about listings come only from listing records.
- Settings: `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_DAILY_USD`. Details in `09_thida_ai.md`. Only non-Chinese providers are allowed, and DeepSeek as the exception that the organizers allowed. Keys never go in Git.

## Simulate (SHOULD)
`newly_reached_clinic` and `newly_reached_school` already answer "what if one opened here?" for a single hex.

## Honest framing for judges
"We count who is left out, choose the sites that reach the most of them, and let AI only write the explanation." Do not call it deep learning or prediction.

## Acceptance tests
- [x] Education and healthcare are scored separately, and pharmacies are excluded
- [x] The Top 5 equals the exact best answer and is recounted by separate code
- [x] Stability is tested and shown as a status
- [ ] The API returns the Top 5 from `top5.json` in its order
- [ ] The explanation falls back to the template when the model is off or its reply is invalid
- [ ] A provider outside the allowlist is refused
- [ ] No text mentions ratings, reviews, traffic or footfall as data we have
