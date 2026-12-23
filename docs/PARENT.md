# PARENT.md: Domroy Master Plan

*Source of truth. Child files add detail and must not contradict this file. If a child needs a change here, update PARENT first, then the child.*

## 1. What we are building
**Domroy** (Team Domner) is an open-data, AI-assisted site-selection platform for Phnom Penh. It shows where clinics and schools are most needed, and connects operators with available spaces there.

Flow: **Explore → Analyze → Recommend (Top-5) → matching Listings → Contact.** Simulate is a nice-to-have.

**Two audiences** *(priority below is proposed, not yet confirmed by the team lead)*
| Audience | Question they ask | Role in the product |
|---|---|---|
| Government and private operators (schools, hospitals, clinics) | "Where is a new clinic or school most needed?" | **Core of the pitch and the MUST demo** (gap score) |
| Small business owners (coffee shop, restaurant) | "Should I open a coffee shop here?" | **Second feature: Business finder** (business score), SHOULD tier |

## 1a. Current state (23 Dec)
- **The data and scores are done and frozen.** They are in `data/domroy-data/`, and `data/clean/` holds the same results for the app. The app, the slides and the pitch use only these numbers.
- 804 H3 hexes, 96 Sangkats, 2,558,395 people (WorldPop 2025 estimate), 765 health places and 1,121 education places in the city.
- **377,792 people (14.8%) live more than 1 km from a health place, and 34,660 children (5.4%) more than 1 km from a school.**
- The Top 5 clinic sites together reach 56,432 of these people. The Top 5 school sites reach 8,122 of the children.
- Business scores are ready for coffee shops and restaurants.
- **Still open:** a Khmer reader has to approve the Khmer explanations, and school site 1 is unconfirmed.
- **No ratings, reviews, visits, traffic counts or footfall exist in any open source we use. Never claim them.**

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
Business finder for small businesses (pick a type such as cafe, see a business score per hex with its reasons; proposed), Simulate what-if pin, report missing facility, listing score card, Khmer/English toggle.

**COULD (only if time remains)**
Accounts, photos, admin approval, LLM feasibility briefs, PDF report.

**Drop order if behind:** photos, accounts, admin approval, Simulate extras, LLM briefs. Never drop MUST items.

## 4. Architecture overview
- **Frontend:** map UI (MapLibre or Leaflet, CARTO Positron basemap).
- **Backend:** Express + TypeScript REST API.
- **Database:** MongoDB with a geospatial index (`listings`, `reports`). Hex data stays as static GeoJSON/JSON files.
- **Data pipeline:** Python in `data/domroy-data`, frozen 23 Dec. `data/scripts/build.py` copies the results into `data/clean`, and `validate.py` checks them.
- **Hosting:** free tiers. Deploy early (by 22 Dec).

## 5. Shared contracts (agree now, never change silently)
**Hex object (data → frontend/backend)**
```json
{ "hex_id": "string", "sangkat_id": "string", "population": 0,
  "nearest_clinic_km": 0.0, "clinic_count_1km": 0,
  "newly_reached_clinic": 0, "gap_score_clinic": 0,
  "nearest_school_km": 0.0, "school_count_1km": 0,
  "newly_reached_school": 0, "gap_score_school": 0,
  "land_price_band": "low|mid|high|no data" }
```
*Changed 23 Dec with the final data:* gap scores are 0 to 100, `newly_reached_*` is new and `road_score` is gone. "clinic" covers clinics, hospitals, doctors and health centres, without pharmacies.

**Top 5 site (`top5.json`):** `rank`, `hex_id`, `lat`, `lon`, `sangkat`, `khan`, `newly_reached`, `nearest_now`, `status`, `explanation_en`, `explanation_km`. Columns are in `docs/data_dictionary.md`.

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
| GET | `/api/recommend?vertical=&limit=5` | the Top 5 sites from `top5.json`, in their order, with numbers, status and explanation |
| GET | `/api/listings?hex_id=&usage=` | listings in/near a hex |
| POST | `/api/listings` | create listing |
| POST | `/api/reports` | report missing/closed facility |
| GET | `/api/place-types` | business types users can pick: coffee shop, restaurant, pharmacy (no score) |
| GET | `/api/opportunity?type=coffee_shop&limit=5` | hexes with the highest business score, with competitor count (proposed, Business finder) |

**Place types (Business finder):** a coffee shop is a coffee shop, cafe, tea room or bubble-tea shop. The rules are in `data/domroy-data/config/business_types.json`.

## 6. Scoring rules
Full detail in `04_scoring_ai.md`.

**Gap score (clinics and schools separately):** `100 × people newly within 1 km / the most any hex reaches`. No weights. Chosen by the team lead on 22 December. Clinics count residents, schools count children aged 5 to 17. Call it a **potential service-gap indicator**, not a measure of unmet need.

**Top 5:** chosen together so nobody is counted twice. It is not the five highest gap scores. Read it from `data/clean/top5.json`.

**Business score (coffee shops and restaurants, SHOULD):** `room_score` ranks hexes by residents per shop. Always show the competitor count. It is never a chance of success.

**Rules for every score**
- The same data always gives the same result. The backend reads the scores and does not calculate them again.
- Every result shows the numbers behind it.
- Open data only. **No pay-to-rank:** listings and payments never change a score.
- AI explains scores and never calculates them.
- Missing values stay "no data" and never become zero.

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
| `01_data.md` | Lean Sokkong | done and frozen 23 Dec |
| `02_backend.md` | Eang Lang | in progress: scaffold and `/api/health` merged (PR 1) |
| `03_frontend.md` | Sophat Panhaseth + Eang Lang | todo |
| `04_scoring_ai.md` | Lean Sokkong | scores done and frozen 23 Dec; live AI text in the app open |
| `05_playbook_pitch.md` | Kruy Seyha | todo |

## 9. Integration plan (how children combine into the parent)
| Checkpoint | Test |
|---|---|
| **A, end of 21 Dec** | Contracts agreed; mock API returning contract-shaped JSON |
| **B, end of 22 Dec** | Frontend shows real hex layer; backend serves `/hexes` and `/analyze`; first public deploy |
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
- Listing fee: free now, paid featured later (recommended). Confirm.
- Pitch language: English, Khmer, or both.
- Live demo or recorded.
- Real interviews: who and when.
