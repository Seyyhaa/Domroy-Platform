# PARENT.md: Domroy Master Plan

*Source of truth. Child files add detail and must not contradict this file. If a child needs a change here, update PARENT first, then the child.*

## 1. What we are building
**Domroy** (Team Domner) is an open-data, AI-assisted site-selection platform for Phnom Penh. It shows where clinics and schools are most needed, and connects operators with available spaces there.

Flow: **Explore → Analyze → Recommend (Top-5) → matching Listings → Contact.** Simulate is a nice-to-have.

**Two audiences** *(priority below is proposed, not yet confirmed by the team lead)*
| Audience | Question they ask | Role in the product |
|---|---|---|
| Government and private operators (schools, hospitals, clinics) | "Where is a new clinic or school most needed?" | **Core of the pitch and the MUST demo** (gap score) |
| Small business owners (cafe, shop, restaurant and similar) | "Should I open a cafe here?" | **Second feature: Business finder** for any place type (opportunity score), SHOULD tier |

## 1a. Current state (20 Dec)
- **Data is real, not sample.** 804 H3 hexes (resolution 8) covering Phnom Penh; 96 real Sangkats (Open Development Cambodia, 2015 boundaries); WorldPop 2025 population, 2.55 million in hexes; 2,055 clinic-vertical and school-vertical facilities. Built by the data pipeline in PR 2 (`data/scripts`, outputs in `data/clean`).
- **Place context for the Business finder:** `places.csv` (36,824 places, 745 specific types, brand, chain size, contact flags), `place_types.json` (type list and counts) and `hex_place_counts.json` (count of each type per hex).
- **Still missing:** OpenStreetMap points (the cloud build machine is blocked by the OSM servers; a teammate adds them from a laptop, steps in `data/README.md`). OSM land use and roads already come in through Overture.
- **Still an estimate:** `land_price_band` is a distance-from-centre rule, not real prices, until a land-price file is added.
- **No ratings, reviews, visits or foot-traffic data exist in any open source we use. Never claim them.**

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
1. Hex gap map of Phnom Penh (population vs clinics and schools)
2. Analyze: click a spot, see 1/2/3 km metrics and gap score
3. Top-5 recommended zones with visible reasons
4. Simple listings: add a listing pin (no login), show listings inside Top-5 zones, labelled "Demo data" when sample
5. Public URL, works on a phone, and a backup demo video

**SHOULD (if ahead after 23 Dec)**
Business finder for small businesses (pick a type such as cafe, see an opportunity score per hex with its reasons; proposed), Simulate what-if pin, report missing facility, listing score card, Khmer/English toggle.

**COULD (only if time remains)**
Accounts, photos, admin approval, LLM feasibility briefs, PDF report.

**Drop order if behind:** photos, accounts, admin approval, Simulate extras, LLM briefs. Never drop MUST items.

## 4. Architecture overview
- **Frontend:** map UI (MapLibre or Leaflet, CARTO Positron basemap).
- **Backend:** Express + TypeScript REST API.
- **Database:** MongoDB with a geospatial index (`listings`, `reports`). Hex data stays as static GeoJSON/JSON files.
- **Data pipeline:** Python (pandas, geopandas, H3) in `data/scripts`, output files committed to `data/clean`. Built and validated (`validate.py`); Overture release pinned so rebuilds are identical.
- **Hosting:** free tiers. Deploy early (by 22 Dec).

## 5. Shared contracts (agree now, never change silently)
**Hex object (data → frontend/backend)**
```json
{ "hex_id": "string", "sangkat_id": "string", "population": 0,
  "nearest_clinic_km": 0.0, "nearest_school_km": 0.0,
  "clinic_count_1km": 0, "school_count_1km": 0,
  "road_score": 0.0, "land_price_band": "low|mid|high",
  "gap_score_clinic": 0.0, "gap_score_school": 0.0 }
```
**Listing object**
```json
{ "id": "string", "type": "rent|sale", "usage": "clinic|school|any",
  "price_usd": 0, "size_m2": 0, "lat": 0.0, "lon": 0.0,
  "sangkat_id": "string", "contact": "string",
  "is_demo": true, "status": "approved", "created_at": "ISO date" }
```
**API (v1)**
| Method | Path | Returns |
|---|---|---|
| GET | `/api/hexes?vertical=clinic` | hex array |
| GET | `/api/analyze?lat=&lon=&radius=` | metrics for a point |
| GET | `/api/recommend?vertical=&limit=5` | top-N hexes with score breakdown |
| GET | `/api/listings?hex_id=&usage=` | listings in/near a hex |
| POST | `/api/listings` | create listing |
| POST | `/api/reports` | report missing/closed facility |
| GET | `/api/place-types` | business types users can pick (proposed, Business finder) |
| GET | `/api/opportunity?type=cafe&limit=5` | top-N hexes for a business type with score breakdown (proposed, Business finder) |

**Place type groups (Business finder):** some Overture types mean the same business to a user. They are counted together as one type and as competitors of each other. Fixed so far: `cafe` + `coffee_shop` = **cafe**. Add new groups in one config file, never in code.

## 6. Scoring rule (single definition)
**Clinics and schools (gap score), current formula:**
`gap_score = 0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability` (each factor normalized 0–1). Weights live in one config file (`data/scripts/scoring_config.json`).

**Finding on real data:** this formula ranks the dense, well-served centre on top (median distance to the nearest clinic in the top 20 hexes is 0.12 km), because nothing measures supply per person.

**Recommended change (pending the team lead's decision):** replace `demand` with underserved demand:
`demand_underserved = demand / (1 + facilities of the vertical within 1 km)`, normalized 0–1. With it, Chbar Ampov, Chraoy Chongvar, Praek Pnov and Russey Keo rank top for clinics, which matches the per-Khan facility counts in `docs/data_quality.md`. Until decided, the current formula stays in the files.

**Small businesses (opportunity score, proposed):** use the open-data signals and draft formula in `docs/business_location_signals.md` (people nearby, anchors, road score, competition). Weights are a starting point for the team to agree.

**Rules for both scores**
- Every result returns its factor values so the UI can show *why*.
- Scores use **open data only**; listings never change them.
- **AI explains scores; it never computes them.** It can write a short English or Khmer reason from the factor values (non-Chinese model, cached).
- No ratings, reviews or foot-traffic data exist. Do not claim or invent popularity; use the stated proxies and name them as proxies.

## 7. Working rules (for the team and AI agents)
1. One child file = one owner = one branch. Merge small and often.
2. Run `npm run check` (types, lint, tests) before every merge. Commit only when green.
3. Prompt AI agents with a spec: goal, inputs, outputs, acceptance tests (copy from the child file). One small change per prompt, review the diff.
4. Never invent packages, data or numbers. Mark sample data as demo.
5. Keep raw data untouched. Document every cleaning step.
6. Daily 10-minute sync; update the checklist in PARENT.

## 8. Child files and owners
| Child | Owner | Status |
|---|---|---|
| `01_data.md` | Lean Sokkong | mostly done (PR 2): real hex file built and validated; OSM points and land prices remain |
| `02_backend.md` | Eang Lang | in progress: scaffold and `/api/health` merged (PR 1) |
| `03_frontend.md` | Sophat Panhaseth + Eang Lang | todo |
| `04_scoring_ai.md` | Lean Sokkong | in progress: current formula computed in the data build; formula choice pending |
| `05_playbook_pitch.md` | Kruy Seyha | todo |

## 9. Integration plan (how children combine into the parent)
| Checkpoint | Test |
|---|---|
| **A, end of 21 Dec** | Contracts agreed; ~~sample hex file~~ real hex file done (PR 2); mock API returning contract-shaped JSON; gap formula decided (current vs underserved) |
| **B, end of 22 Dec** | Frontend shows real hex layer; backend serves `/hexes` and `/analyze`; first public deploy; OSM points merged if a teammate has fetched them |
| **C, end of 23 Dec** | Full demo story works end to end (MUST list); start Business finder only if C passes |
| **D, end of 24 Dec** | Feature freeze; polish, bug fixes, phone test, Playbook mostly written |
| **E, 25 Dec** | Slides 17:00, URL 20:00, backup video |

Each child delivers against its checkpoint and its acceptance tests. Merge to `main` only when its tests pass and the integration smoke test (section 10) still passes.

## 10. Smoke test (run after every merge)
1. Open the public URL on a phone. The map loads in under 5 seconds.
2. Click a spot in an underserved Khan (for example Praek Pnov or Chbar Ampov). Metrics appear.
3. Top-5 list shows five zones, each with reasons.
4. Open the first zone. At least one listing appears with a "Demo data" label if sample.
5. Add a listing. It saves and appears on reload.

## 11. Open decisions
- **Audience priority:** clinics and schools as the core, Business finder second (proposed). Confirm.
- **Gap formula:** current, or the underserved-demand variant (recommended). Decide by checkpoint A.
- **Business finder weights** and which place types to offer first (cafe suggested).
- **Land price source:** who finds public Sangkat ranges for `data/raw/land_price/land_price_bands.csv`.
- **OSM fetch:** which teammate runs `fetch_osm.py` from a laptop, and by when.
- Listing fee: free now, paid featured later (recommended). Confirm.
- Pitch language: English, Khmer, or both.
- Live demo or recorded.
- Real interviews: who and when.
