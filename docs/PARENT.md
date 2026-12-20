# PARENT.md: Domroy Master Plan

*Source of truth. Child files add detail and must not contradict this file. If a child needs a change here, update PARENT first, then the child.*

## 1. What we are building
**Domroy** (Team Domner) is an open-data, AI-assisted site-selection platform for Phnom Penh. It shows where clinics and schools are most needed, and connects operators with available spaces there.

Flow: **Explore → Analyze → Recommend (Top-5) → matching Listings → Contact.** Simulate is a nice-to-have.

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
Simulate what-if pin, report missing facility, listing score card, Khmer/English toggle.

**COULD (only if time remains)**
Accounts, photos, admin approval, LLM feasibility briefs, PDF report.

**Drop order if behind:** photos, accounts, admin approval, Simulate extras, LLM briefs. Never drop MUST items.

## 4. Architecture overview
- **Frontend:** map UI (MapLibre or Leaflet, CARTO Positron basemap).
- **Backend:** Express + TypeScript REST API.
- **Database:** MongoDB with a geospatial index (`listings`, `reports`). Hex data stays as static GeoJSON/JSON files.
- **Data pipeline:** Python (pandas, geopandas) run locally, output files committed to `/data/clean`.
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

## 6. Scoring rule (single definition)
`gap_score = 0.40·demand + 0.30·distance_gap + 0.20·access + 0.10·affordability` (each factor normalized 0–1). Weights live in one config file. Every recommendation returns its factor values so the UI can show *why*. The gap score uses **open data only**; listings never change it.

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
| `01_data.md` | Lean Sokkong | todo |
| `02_backend.md` | Eang Lang | todo |
| `03_frontend.md` | Sophat Panhaseth + Eang Lang | todo |
| `04_scoring_ai.md` | Lean Sokkong | todo |
| `05_playbook_pitch.md` | Kruy Seyha | todo |

## 9. Integration plan (how children combine into the parent)
| Checkpoint | Test |
|---|---|
| **A, end of 21 Dec** | Contracts agreed; `data/clean` sample hex file and mock API returning contract-shaped JSON |
| **B, end of 22 Dec** | Frontend shows real hex layer; backend serves `/hexes` and `/analyze`; first public deploy |
| **C, end of 23 Dec** | Full demo story works end to end (MUST list) |
| **D, end of 24 Dec** | Feature freeze; polish, bug fixes, phone test, Playbook mostly written |
| **E, 25 Dec** | Slides 17:00, URL 20:00, backup video |

Each child delivers against its checkpoint and its acceptance tests. Merge to `main` only when its tests pass and the integration smoke test (section 10) still passes.

## 10. Smoke test (run after every merge)
1. Open the public URL on a phone. The map loads in under 5 seconds.
2. Click a spot in Sen Sok. Metrics appear.
3. Top-5 list shows five zones, each with reasons.
4. Open the first zone. At least one listing appears with a "Demo data" label if sample.
5. Add a listing. It saves and appears on reload.

## 11. Open decisions
- Listing fee: free now, paid featured later (recommended). Confirm.
- Pitch language: English, Khmer, or both.
- Live demo or recorded.
- Real interviews: who and when.
