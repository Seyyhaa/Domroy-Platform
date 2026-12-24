# PARENT.md: Domroy Master Plan

*Source of truth. Child files add detail and must not contradict this file. If a child needs a change here, update PARENT first, then the child.*

*Updated 23 Dec with the final data and 20 Dec with the refined project scope (`domroy_refined_project_scope.md`): three separate engines on one map, explainable-AI flow, and a minimum marketplace for the 5-day build.*

## 1. What we are building
**Domroy** (Team Domner) turns Phnom Penh's open geospatial data into explainable location intelligence. It helps decision-makers find potential gaps in schools and healthcare, helps entrepreneurs compare business locations, and helps people find places for rent or sale.

> Domroy transforms Phnom Penh's open geospatial data into explainable location intelligence, helping decision-makers identify potential infrastructure gaps, entrepreneurs compare business locations, and people discover properties available for rent or sale.

**Three separate engines, one shared map**
| Engine | Question it answers | Who asks | Priority |
|---|---|---|---|
| **Infrastructure Intelligence** | "Which areas may be underserved by schools or healthcare?" | Government, NGOs, private school and clinic operators | **Core, MUST** (gap score) |
| **Business Location Intelligence** | "How does this area compare for a coffee shop?" | Small business owners | **Second, SHOULD** (business score) |
| **Property Marketplace** | "Are there places for rent or sale here that fit my needs?" | Property seekers, owners and agents | **Connected feature, MUST in minimum form** |

The engines share the geographic data layer (H3 grid, population, Sangkats, facilities, places) but **are not the same analytical system**. Each has its own inputs, rules and outputs.

**The key distinction (say it in the UI and the pitch):**
- A high suitability or gap score **never means a property is available** there.
- An available property **never means the area is suitable**.
- On the map, selecting an area can show both its scores and matching listings, but in **visibly separate panels**.

Flow: **Explore → Analyze → Recommend (Top-5) → see listings in that area (separate panel) → Contact.** Simulate is a nice-to-have.

## 1a. Current state (23 Dec)
- **The data and scores are done and frozen.** They are in `data/domroy-data/`, and `data/clean/` holds the same results for the app. The app, the slides and the pitch use only these numbers.
- 804 H3 hexes, 96 Sangkats, 2,558,395 people (WorldPop 2025 estimate), 765 health places and 1,121 education places in the city.
- **377,792 people (14.8%) live more than 1 km from a health place, and 34,660 children (5.4%) more than 1 km from a school.**
- The Top 5 clinic sites together reach 56,432 of these people. The Top 5 school sites reach 8,122 of the children.
- Business scores are ready for coffee shops and restaurants.
- **Still open:** a Khmer reader has to approve the Khmer explanations, and school site 1 is unconfirmed.
- **No ratings, reviews, visits, traffic counts or footfall exist in any open source we use. Never claim them.**

## 1b. Data caveats to disclose (UI methodology page, Playbook, Q&A)
- **Places can be missing.** The data holds what is published online or officially. With only OpenStreetMap and the official lists, 29.2% of people would be beyond 1 km from a health place instead of 14.8%.
- **Clinic and hospital labels are noisy**, so they are counted together with doctors and health centres. **Pharmacies are not counted.**
- **Population is a model estimate** for 2025.
- **1 km is a straight line**, not walking distance or travel time. Rivers and bridges change real access.
- **The Top 5 depends on the 1 km radius.** With 500 m or 2 km most sites change.
- **The land band is the 2011 tax value**, not a market price, and is missing for 506 of 804 hexes. No score uses it.
- **The commune layer is older than the 2019 changes.** Boeng Keng Kang and Kamboul are not separate Khans.
- No site was visited.

## 2. Hard constraints
| Item | Value |
|---|---|
| Slides due | 25 Dec 17:00 |
| Public URL live | 25 Dec 20:00 |
| Demo day | 26 Dec, 3-minute pitch |
| Feature freeze | evening of 24 Dec |
| Team | 4 people |
| AI tools | one refundable $20 subscription, **no Chinese AI**. Exception: the organizers allowed DeepSeek for Thida (Seyha asked, 24 Dec) |
| Scoring | Open data 30, Innovation 20, Business 20, Problem 15, Impact 10, Pitch 5 |
| Deliverables | public MVP, pitching slides, digital Playbook, signed AI invoice |

## 3. Scope tiers (cut line)
**MUST (demo fails without these)**
1. Gap map of Phnom Penh for **education** and **healthcare** (kept separate)
2. Analyze: click a spot, see 500 m, 1 km and 2 km metrics and the gap score with the numbers behind it
3. Top-5 for each service category, each with its numbers and a short evidence-based reason (deterministic text; LLM optional)
4. **Minimum marketplace** (section 3a)
5. Methodology and limitations note in the UI
6. Public URL, works on a phone, and a backup demo video

**SHOULD (scheduled 22–23 Dec, cut first if behind)**
Business Location Intelligence for coffee shops and restaurants (business score, visible competitor count, reasons), LLM explanation layer with deterministic fallback, Simulate what-if pin, report missing facility, Khmer/English toggle.

**COULD (only if time remains)**
Radius listing search, more business types, PDF report.

**Drop order if behind:** Simulate, LLM layer (keep the deterministic reason), more business types, Business Location Intelligence. Never drop MUST items.

## 3a. Minimum marketplace (5-day build)
- **Listing form.** One pin on the map at the property's actual location. *Changed 24 Dec: posting needs an account with the landlord or broker role; browsing never does. See `06_next_steps.md` section 5, including the fallback.*
- Fields: transaction type (rent or sale), property type (house, apartment, land, shop house, commercial space), price (USD), size (m²), contact.
- Saved to the database. `h3_id` and `sangkat_id` are **derived from the pin's coordinates** on the server, never typed by the user.
- **Status:** `active` or `inactive`. Only `active` listings appear in search.
- **Search:** by selected H3 cell or selected Sangkat. The UI says which one is in use. Never mix them silently.
- Every sample or seeded listing is labelled **"Demo data"**. Nothing is labelled "verified".
- Empty result says "No matching active listings in Domroy", never "no properties exist".

**After the hackathon (not in this build):** moderation and review queue, owner vs authorized-agent verification, reporting path for bad listings, radius search, statuses rented / sold / expired / rejected, payment and subscriptions, featured listings, real-time inventory sync, automated valuation, travel-time modelling, revenue prediction.

## 4. Architecture overview
- **Shared geospatial data layer:** H3 grid, population, Sangkats, facilities, places with normalized categories (static JSON/GeoJSON in `data/clean`).
- **Independent services (separate modules in the backend):** `infrastructure` (gap scores), `business` (suitability scores), `marketplace` (listings). No module reads another's outputs to change its scores.
- **Explanation layer:** builds an evidence object from deterministic results, then optional LLM text (section 6a).
- **Frontend:** map UI (MapLibre or Leaflet, CARTO Positron basemap).
- **Backend:** Express + TypeScript REST API.
- **Database:** MongoDB with a geospatial index (`listings`, `reports`). Hex data stays as static files.
- **Data pipeline:** Python in `data/domroy-data`, frozen 23 Dec. `data/scripts/build.py` copies the results into `data/clean`, and `validate.py` checks them.
- **Hosting:** free tiers. First deploy by 22 Dec.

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

**Listing object (changed 20 Dec for the refined scope)**
```json
{ "id": "string", "transaction_type": "rent|sale",
  "property_type": "house|apartment|land|shop_house|commercial",
  "price_usd": 0, "size_m2": 0, "lat": 0.0, "lon": 0.0,
  "h3_id": "string", "sangkat_id": "string", "contact": "string",
  "title": "string", "description": "string",
  "features": ["string"], "photos": ["photo id"],
  "is_demo": true, "status": "active|inactive",
  "created_at": "ISO date", "updated_at": "ISO date" }
```
Replaces the old `type` and `usage` fields and the `approved` status. *Added 24 Dec:* `title`, `description`, `features` and `photos`, all optional. `inactive` is a draft that only its owner sees. *Changed 24 Dec:* `contact` is only on your own listings. For any other listing, ask for it with `GET /api/listings/:id/contact`.

**API (v1)**
| Method | Path | Returns |
|---|---|---|
| GET | `/api/hexes?vertical=clinic` | hex array. `/api/hexes.geojson` has the shapes for the map |
| GET | `/api/sangkats` | Sangkat names in English and Khmer, Khan and label position |
| GET | `/api/analyze?lat=&lon=&radius=` | metrics of the hexagon that holds the point. Looked up, never added up again |
| GET | `/api/recommend?vertical=&limit=5` | the Top 5 sites from `top5.json`, in their order, with numbers, status and explanation |
| GET | `/api/explain?engine=&id=` | evidence object and explanation text (LLM or fallback) |
| GET | `/api/listings?h3_id=` or `?sangkat_id=` | active listings in that cell or Sangkat (plus filters below) |
| GET | `/api/listings/:id/contact` | the owner's phone or email. 30 an hour for one visitor |
| POST | `/api/auth/delete-user` | delete your own account and everything in it. Needs `password` |
| POST | `/api/listings` | create listing (landlord or broker account). `403 confirm_email` when the server sends email and the address is not confirmed |
| PATCH | `/api/listings/:id` | change a listing or set status active/inactive (owner or admin) |
| DELETE | `/api/listings/:id` | delete a listing and its photos (owner or admin) |
| PUT | `/api/listings/:id/photos` | replace the photos: up to 4 JPEG files, 300 KB each (owner or admin) |
| GET | `/api/photos/:id` | one photo. A draft's photos are as private as the draft |
| GET | `/api/me`, `/api/me/listings` | the signed-in account and its listings |
| PATCH | `/api/me/role` | choose user, landlord or broker |
| GET | `/api/alerts` | the signed-in account's competitor alerts, and if Telegram is connected |
| POST | `/api/alerts` | turn an alert on: `type` with `hex_id` and `radius`, or with `sangkat_id` |
| DELETE | `/api/alerts/:id` | turn an alert off |
| POST, DELETE | `/api/telegram/link` | get the link that connects Telegram, or disconnect |
| POST | `/api/telegram/webhook` | only for Telegram: messages sent to the bot |
| any | `/api/auth/*` | sign up, sign in, sign out (Better Auth) |
| POST | `/api/reports` | report missing/closed facility (SHOULD) |
| GET | `/api/place-types` | `{groups, place_types}`: 63 types users can pick, with `has_score` and a `note` that says why a type has no score |
| GET | `/api/places?type=&lat=&lon=&radius=` | places of one type around a point, with source and licence |
| GET | `/api/nearby?lat=&lon=&radius=` | count of every place type around a point |
| GET | `/api/open-data` | the Open Development Cambodia layers with year, limit, source and licence |
| GET | `/api/open-data/layers/:id` | one layer as GeoJSON |
| GET | `/api/open-data/areas/:hexId?radius=` | public schools and pupils, NSSF health places, bus lines, piped water and EV charging around a hexagon |
| GET | `/api/sources` | place and layer sources with licences |
| GET | `/api/suitability?type=coffee_shop&limit=5` | hexes with the highest business score, with competitor count (SHOULD) |

Listing filters: `transaction_type`, `property_type`, `min_price`, `max_price`, `min_size`, `max_size`.

**Place types (business score):** a coffee shop is a coffee shop, cafe, tea room or bubble-tea shop, and these are the **direct competitors**. Restaurants are a separate type. The rules are in `data/domroy-data/config/business_types.json`.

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

## 6a. Explainable AI
**AI explains results; it never calculates or invents them.**
1. Code computes scores, rankings and the numbers behind them.
2. The app builds a structured evidence object.
3. An LLM gets the evidence and a constrained prompt, and writes a short explanation.
4. If the model is off, fails or returns invalid output, a **deterministic template explanation** is used.

The LLM must not invent facility capacity, travel times, traffic, footfall, revenue or success odds, property prices, availability or verification. **Marketplace facts come only from listing records.**

Settings are the env vars `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_DAILY_USD` (`docs/09_thida_ai.md`), checked against an **allowlist of providers** (non-Chinese, and DeepSeek as the allowed exception). Keys stay in env vars; never commit `.env`.

## 6b. Labelling and trust rules
- Sample listings: "Demo data", always. Never imply real, verified or currently available.
- Show listing status and last-updated date.
- No "verified" badge anywhere in this build.
- Limits are named: 1 km is a straight line, and the land band is the 2011 tax value.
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
| `01_data.md` | Lean Sokkong | done and frozen 23 Dec |
| `02_backend.md` | Eang Lang | built 24 Dec (PR 7): data, accounts, listings. `/api/reports` not built |
| `03_frontend.md` | Sophat Panhaseth + Eang Lang | built 24 Dec (PR 7); Khmer text needs a reader |
| `04_scoring_ai.md` | Lean Sokkong | scores done and frozen 23 Dec; live AI text in the app open |
| `05_playbook_pitch.md` | Kruy Seyha | todo |
| `06_next_steps.md` | Kruy Seyha | plan to the deadlines and beyond, 24 Dec |
| `07_deploy.md` | Eang Lang | steps to put it online, todo |
| `08_telegram_alerts.md` | Eang Lang | Telegram competitor alerts: setup, rules, limits |
| `10_docker.md` | Kruy Seyha | Docker for our own server, or as plan B. Not needed for `07_deploy.md` |
| `11_aws_ec2.md` | Kruy Seyha | One command that puts everything on an AWS EC2 server, with nginx and HTTPS |
| `12_security.md` | Kruy Seyha | Floods, copying and personal data: what is built and what is not |
| `13_email.md` | Kruy Seyha | Email for password resets and confirming addresses: setup with Gmail or another service |

## 9. Schedule and integration checkpoints
| Date | Priority | Checkpoint test |
|---|---|---|
| **21–22 Dec** | Verify files, schemas, coordinates, H3 joins, data-quality issues; contracts agreed; mock API | Data checked; first public deploy by end of 22 Dec; frontend shows real hex layer |
| **22–23 Dec** | Gap scores, Top 5 and business scores; backend serves `/hexes`, `/analyze` | Scores frozen 23 Dec (section 6) |
| **23–24 Dec** | Map, ranked results, evidence explanations, basic listing form and search | Full MUST demo works end to end |
| **24 Dec evening** | Feature freeze; polish, phone test, Playbook mostly written | Smoke test passes |
| **25 Dec** | Slides by 17:00; public URL tested by 20:00; backup video | Submitted |
| **26 Dec** | Three-minute demo | |

Merge to `main` only when a child's tests pass and the smoke test (section 10) still passes.

## 10. Smoke test (run after every merge)
1. Open the public URL on a phone. The map loads in under 5 seconds.
2. Switch between education and healthcare. Each shows its own gap layer.
3. Click a spot in an outer Khan (for example Praek Pnov or Chbar Ampov). Metrics and the gap score appear.
4. Top-5 list shows five areas, each with an explanation.
5. Select an area. The listings panel is separate from the scores, and shows active listings with a "Demo data" label, or "No matching active listings".
6. Add a listing. It saves, gets an H3 cell and Sangkat from its pin, and appears on reload.

## 11. Open decisions
- Listing fee: free now, paid featured later (recommended). Confirm.
- Pitch language: English, Khmer, or both.
- Live demo or recorded.
- Real interviews: who and when.
