# PARENT.md: Domroy Master Plan

*Source of truth. Child files add detail and must not contradict this file. If a child needs a change here, update PARENT first, then the child.*

*Updated 20 Dec with the refined project scope (`domroy_refined_project_scope.md`): three separate engines on one map, formula comparison, explainable-AI flow, and a minimum marketplace for the 5-day build.*

## 1. What we are building
**Domroy** (Team Domner) turns Phnom Penh's open geospatial data into explainable location intelligence. It helps decision-makers find potential gaps in schools and healthcare, helps entrepreneurs compare business locations, and helps people find places for rent or sale.

> Domroy transforms Phnom Penh's open geospatial data into explainable location intelligence, helping decision-makers identify potential infrastructure gaps, entrepreneurs compare business locations, and people discover properties available for rent or sale.

**Three separate engines, one shared map**
| Engine | Question it answers | Who asks | Priority |
|---|---|---|---|
| **Infrastructure Intelligence** | "Which areas may be underserved by schools or healthcare?" | Government, NGOs, private school and clinic operators | **Core, MUST** (gap score) |
| **Business Location Intelligence** | "How suitable is this area, relative to others, for a cafe?" | Small business owners | **Second, SHOULD** (suitability score) |
| **Property Marketplace** | "Are there places for rent or sale here that fit my needs?" | Property seekers, owners and agents | **Connected feature, MUST in minimum form** |

The engines share the geographic data layer (H3 grid, population, Sangkats, facilities, places) but **are not the same analytical system**. Each has its own inputs, rules and outputs.

**The key distinction (say it in the UI and the pitch):**
- A high suitability or gap score **never means a property is available** there.
- An available property **never means the area is suitable**.
- On the map, selecting an area can show both its scores and matching listings, but in **visibly separate panels**.

Flow: **Explore → Analyze → Recommend (Top-5) → see listings in that area (separate panel) → Contact.** Simulate is a nice-to-have.

## 1a. Current state (20 Dec)
- **Data is real, not sample.** 804 H3 hexes (resolution 8) covering Phnom Penh; 96 Sangkats (Open Development Cambodia, 2015 boundaries); WorldPop 2025 population, 2.55 million in hexes; 2,055 facility records (clinics, hospitals, pharmacies, schools, kindergartens). Built by the data pipeline in PR 2 (`data/scripts`, outputs in `data/clean`).
- **Place context for business suitability:** `places.csv` (36,824 places, 745 specific types, brand, chain size, contact flags), `place_types.json` and `hex_place_counts.json`.
- **Still missing:** OpenStreetMap points (OSM servers block the cloud build machine; a teammate adds them from a laptop, steps in `data/README.md`).
- **Still an estimate:** `land_price_band` is a distance-from-centre rule, not observed prices.
- **No ratings, reviews, visits, pedestrian counts, traffic counts or verified footfall exist in any open source we use. Never claim them.**
- The figures above must be re-checked against the files (verification checklist in `01_data.md`) before they go on a slide as final.

## 1b. Data caveats to disclose (UI methodology page, Playbook, Q&A)
- **Health labels are noisy:** small private clinics may be tagged as hospitals. Use a **combined clinic + hospital count** for healthcare. **Pharmacies are not counted as clinics or hospitals** in the gap score.
- **Missing OSM points:** do not assume they are in the cloud dataset.
- **Possible duplicates** between Overture and OSM-derived records: treat as *suspected* until checked; keep source ids and provenance.
- **745 place types** must be mapped to a small, documented set of categories; keep the original type so the mapping can be reviewed.
- **Sangkat boundaries are from 2015.** Boeng Keng Kang and Kamboul are not separate Khans in this source.
- **Land price** is a rough distance proxy, not a market price.
- **1 km radius is a proximity proxy**, not walking distance or travel time (rivers and bridges change real access).
- **Road data is road geometry and class, not traffic volume.** Name it "road proxy" or "commercial activity proxy".

## 2. Hard constraints
| Item | Value |
|---|---|
| Slides due | 25 Dec 17:00 |
| Public URL live | 25 Dec 20:00 |
| Demo day | 26 Dec, 3-minute pitch |
| Feature freeze | evening of 24 Dec |
| Team | 4 people |
| AI tools | one refundable $20 subscription, **no Chinese AI** |
| Scoring | Open data 30, Innovation 20, Business 20, Problem 15, Impact 10, Pitch 5 |
| Deliverables | public MVP, pitching slides, digital Playbook, signed AI invoice |

## 3. Scope tiers (cut line)
**MUST (demo fails without these)**
1. Gap map of Phnom Penh for **education** and **healthcare** (kept separate)
2. Analyze: click a spot, see 1/2/3 km metrics and the gap score with its factor values
3. Top-5 for each service category, each with factor values and a short evidence-based reason (deterministic text; LLM optional)
4. **Minimum marketplace** (section 3a)
5. Methodology and limitations note in the UI
6. Public URL, works on a phone, and a backup demo video

**SHOULD (scheduled 22–23 Dec, cut first if behind)**
Business Location Intelligence for cafe (suitability score, visible competitor count, reasons), LLM explanation layer with deterministic fallback, Simulate what-if pin, report missing facility, Khmer/English toggle.

**COULD (only if time remains)**
Radius listing search, more business types, PDF report.

**Drop order if behind:** Simulate, LLM layer (keep the deterministic reason), more business types, Business Location Intelligence. Never drop MUST items.

## 3a. Minimum marketplace (5-day build)
- **Listing form, no login.** One pin on the map at the property's actual location.
- Fields: transaction type (rent or sale), property type (house, apartment, land, shop house, commercial space), price (USD), size (m²), contact.
- Saved to the database. `h3_id` and `sangkat_id` are **derived from the pin's coordinates** on the server, never typed by the user.
- **Status:** `active` or `inactive`. Only `active` listings appear in search.
- **Search:** by selected H3 cell or selected Sangkat. The UI says which one is in use. Never mix them silently.
- Every sample or seeded listing is labelled **"Demo data"**. Nothing is labelled "verified".
- Empty result says "No matching active listings in Domroy", never "no properties exist".

**After the hackathon (not in this build):** seller and agent accounts, moderation and review queue, photos, owner vs authorized-agent verification, reporting path for bad listings, radius search, statuses rented / sold / expired / rejected, payment and subscriptions, featured listings, real-time inventory sync, automated valuation, travel-time modelling, revenue prediction.

## 4. Architecture overview
- **Shared geospatial data layer:** H3 grid, population, Sangkats, facilities, places with normalized categories (static JSON/GeoJSON in `data/clean`).
- **Independent services (separate modules in the backend):** `infrastructure` (gap scores), `business` (suitability scores), `marketplace` (listings). No module reads another's outputs to change its scores.
- **Explanation layer:** builds an evidence object from deterministic results, then optional LLM text (section 6a).
- **Frontend:** map UI (MapLibre or Leaflet, CARTO Positron basemap).
- **Backend:** Express + TypeScript REST API.
- **Database:** MongoDB with a geospatial index (`listings`, `reports`). Hex data stays as static files.
- **Data pipeline:** Python (pandas, geopandas, H3) in `data/scripts`, outputs committed to `data/clean`. Overture release pinned so rebuilds are identical.
- **Hosting:** free tiers. First deploy by 22 Dec.

## 5. Shared contracts (agree now, never change silently)
**Hex object (data → frontend/backend)**
```json
{ "hex_id": "string", "sangkat_id": "string", "population": 0,
  "nearest_clinic_km": 0.0, "nearest_school_km": 0.0,
  "clinic_count_1km": 0, "school_count_1km": 0,
  "road_score": 0.0, "land_price_band": "low|mid|high",
  "gap_score_clinic": 0.0, "gap_score_school": 0.0 }
```
`clinic_count_1km` is the **combined clinic + hospital count** (pharmacies excluded) once the formula comparison lands; until then it is the current build's value. Field names stay the same.

**Listing object (changed 20 Dec for the refined scope)**
```json
{ "id": "string", "transaction_type": "rent|sale",
  "property_type": "house|apartment|land|shop_house|commercial",
  "price_usd": 0, "size_m2": 0, "lat": 0.0, "lon": 0.0,
  "h3_id": "string", "sangkat_id": "string", "contact": "string",
  "is_demo": true, "status": "active|inactive",
  "created_at": "ISO date", "updated_at": "ISO date" }
```
Replaces the old `type` and `usage` fields and the `approved` status.

**API (v1)**
| Method | Path | Returns |
|---|---|---|
| GET | `/api/hexes?vertical=clinic` | hex array |
| GET | `/api/analyze?lat=&lon=&radius=` | metrics for a point |
| GET | `/api/recommend?vertical=&limit=5` | top-N hexes with factor values, score and reason |
| GET | `/api/explain?engine=&id=` | evidence object and explanation text (LLM or fallback) |
| GET | `/api/listings?h3_id=` or `?sangkat_id=` | active listings in that cell or Sangkat (plus filters below) |
| POST | `/api/listings` | create listing (no login) |
| PATCH | `/api/listings/:id` | set status active/inactive |
| POST | `/api/reports` | report missing/closed facility (SHOULD) |
| GET | `/api/place-types` | business types users can pick (SHOULD) |
| GET | `/api/suitability?type=cafe&limit=5` | top-N hexes for a business type with factors and competitor count (SHOULD) |

Listing filters: `transaction_type`, `property_type`, `min_price`, `max_price`, `min_size`, `max_size`.

**Place type groups (business suitability):** `cafe` + `coffee_shop` = **cafe**, and these are the **direct competitors**. Restaurants, bakeries and bubble-tea shops are **not** direct competitors (indirect, separate, only with a clear reason). Groups live in one config file, never in code.

## 6. Scoring rules
Full detail in `04_scoring_ai.md`. Summary:

**Infrastructure gap score (education and healthcare scored separately).** Call the result a **potential service-gap indicator**, not a measure of unmet need. Before freezing, compare at least three formulas on real data:
1. **Existing baseline:** `0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability` (current build; ranks the dense, well-served centre on top).
2. **Demand-to-supply:** `demand / (1 + facilities within 1 km)`.
3. **Weighted multi-factor:** `0.30·population_demand + 0.30·facility_shortage + 0.25·distance_disadvantage + 0.15·population_exposure` (provisional weights).

Pick using a geographic sanity check (Chbar Ampov, Chraoy Chongvar, Praek Pnov, Russey Keo and the centre), top-5 overlap between formulas, and weight/radius sensitivity. **Decision by end of 23 Dec**, recorded here.

**Business suitability score (cafe first, SHOULD).** Relative suitability only, **never** a success probability or revenue estimate. Provisional weights, to be tested:
`0.35·potential_customers + 0.20·commercial_activity_proxy + 0.25·demand_generators + 0.20·competition_opportunity`.
The **direct competitor count is always shown** next to the score, not hidden inside it.

**Rules for every score**
- Deterministic and reproducible. Ties break by full-precision score (desc), then population (desc), then H3 id (asc). Round only for display.
- Every result returns its factor values so the UI can show *why*.
- Scores use open data only. **No pay-to-rank:** listings, payments or featured placement never change a gap or suitability score.
- Edge cases are handled explicitly (table in `04_scoring_ai.md`). Missing values are never silently turned into zero.

## 6a. Explainable AI
**AI explains results; it never calculates or invents them.**
1. Code computes scores, rankings and factor values.
2. The app builds a structured evidence object.
3. An LLM gets the evidence and a constrained prompt, and writes a short explanation.
4. If the model is off, fails or returns invalid output, a **deterministic template explanation** is used.

The LLM must not invent facility capacity, travel times, traffic, footfall, revenue or success odds, property prices, availability or verification. **Marketplace facts come only from listing records.**

Provider is swappable through env vars `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_BASE_URL`, checked against an **allowlist of non-Chinese providers**. Keys stay in env vars; never commit `.env`.

## 6b. Labelling and trust rules
- Sample listings: "Demo data", always. Never imply real, verified or currently available.
- Show listing status and last-updated date.
- No "verified" badge anywhere in this build.
- Proxies are named as proxies (land price estimate, road proxy, 1 km proximity).
- Any future sponsored or featured listing is visibly labelled and never affects scores.

## 7. Working rules (for the team and AI agents)
1. One child file = one owner = one branch. Merge small and often.
2. Run `npm run check` (types, lint, tests) before every merge. Commit only when green.
3. Prompt AI agents with a spec: goal, inputs, outputs, acceptance tests (copy from the child file). One small change per prompt, review the diff.
4. Never invent packages, data or numbers. Mark sample data as demo.
5. Keep raw data untouched. Document every cleaning step.
6. If an expected input file is missing, record its exact name and stop the dependent work; never silently swap in another source.
7. Daily 10-minute sync; update the checklist in PARENT.

## 8. Child files and owners
| Child | Owner | Status |
|---|---|---|
| `01_data.md` | Lean Sokkong | mostly done (PR 2); file and schema verification, category mapping and duplicate checks 21–22 Dec |
| `02_backend.md` | Eang Lang | in progress: scaffold and `/api/health` merged (PR 1) |
| `03_frontend.md` | Sophat Panhaseth + Eang Lang | todo |
| `04_scoring_ai.md` | Lean Sokkong | in progress: formula comparison 22–23 Dec |
| `05_playbook_pitch.md` | Kruy Seyha | todo |

## 9. Schedule and integration checkpoints
| Date | Priority | Checkpoint test |
|---|---|---|
| **21–22 Dec** | Verify files, schemas, coordinates, H3 joins, data-quality issues; contracts agreed; mock API | All six input files checked; first public deploy by end of 22 Dec; frontend shows real hex layer |
| **22–23 Dec** | Implement and compare infrastructure formulas; cafe suitability baseline; backend serves `/hexes`, `/analyze` | Formula decision recorded in section 6 by end of 23 Dec |
| **23–24 Dec** | Map, ranked results, evidence explanations, basic listing form and search | Full MUST demo works end to end |
| **24 Dec evening** | Feature freeze; polish, phone test, Playbook mostly written | Smoke test passes |
| **25 Dec** | Slides by 17:00; public URL tested by 20:00; backup video | Submitted |
| **26 Dec** | Three-minute demo | |

Merge to `main` only when a child's tests pass and the smoke test (section 10) still passes.

## 10. Smoke test (run after every merge)
1. Open the public URL on a phone. The map loads in under 5 seconds.
2. Switch between education and healthcare. Each shows its own gap layer.
3. Click a spot in an outer Khan (for example Praek Pnov or Chbar Ampov). Metrics and factor values appear.
4. Top-5 list shows five areas, each with an explanation.
5. Select an area. The listings panel is separate from the scores, and shows active listings with a "Demo data" label, or "No matching active listings".
6. Add a listing. It saves, gets an H3 cell and Sangkat from its pin, and appears on reload.

## 11. Open decisions
- **Gap formula:** baseline, demand-to-supply, or weighted multi-factor. Decide by end of 23 Dec after the comparison.
- **Gap and cafe weights** are provisional; confirm after sensitivity checks.
- **Land price source:** who finds public Sangkat ranges for `data/raw/land_price/land_price_bands.csv`.
- **OSM fetch:** which teammate runs `fetch_osm.py` from a laptop, and by when.
- Listing fee: free now, paid featured later (recommended). Confirm.
- Pitch language: English, Khmer, or both.
- Live demo or recorded.
- Real interviews: who and when.
