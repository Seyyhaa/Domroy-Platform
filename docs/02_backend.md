# 02_backend.md: Backend API and database (child of PARENT.md)

**Owner:** Eang Lang · **Delivers by:** mock API at checkpoint A, real endpoints at B, listings at C

**Status (24 Dec):** built in PR 7. Where this file differs, `06_next_steps.md` wins: posting needs a landlord or broker account, `/api/analyze` looks up a hexagon and doesn't add hexagons up, and no CORS is needed. `/api/reports` and live AI text are not built. Hosting steps are in `07_deploy.md`.

## Goal
An Express + TypeScript API on MongoDB that serves hex data, point analysis, Top-5 recommendations, explanations and listings, exactly as defined in PARENT.md section 5.

Keep the three engines as **separate modules** (`infrastructure`, `business`, `marketplace`) plus an `explain` module. The marketplace module never reads or writes scores.

## Stack
Express, TypeScript (strict), MongoDB (free cluster) with a `2dsphere` index, Vitest + Supertest, ESLint, Prettier. Secrets in environment variables, never in code.

## Setup (guardrails first)
1. Repo with TypeScript strict, ESLint, Prettier.
2. `npm run check` runs types, lint and tests in one command.
3. Commit only when green.

## Endpoints
| Method | Path | Notes |
|---|---|---|
| GET | `/api/hexes?vertical=` | reads `hexes.json` (cache in memory) |
| GET | `/api/analyze?lat=&lon=&radius=` | aggregates hexes within radius (500 m, 1 km or 2 km) |
| GET | `/api/recommend?vertical=&limit=5` | the Top 5 sites from `top5.json`, in their order, with numbers, status and explanation |
| GET | `/api/explain?engine=&id=` | builds the evidence object, returns LLM text or the deterministic template, plus which one was used |
| GET | `/api/listings?h3_id=` or `?sangkat_id=` | **active** listings in that cell or Sangkat; filters `transaction_type`, `property_type`, `min_price`, `max_price`, `min_size`, `max_size`; response says which search mode was used |
| POST | `/api/listings` | validate and save (MUST: no login); server derives `h3_id` and `sangkat_id` from lat/lon |
| PATCH | `/api/listings/:id` | set `status` to `active` or `inactive` (MUST, no login for the hackathon) |
| POST | `/api/reports` | SHOULD |
| GET | `/api/health` | for deploy checks (done) |
| GET | `/api/place-types` | groups and types users can pick, from `data/places/final/place_types.json` (done) |
| GET | `/api/places?type=&lat=&lon=&radius=&limit=` | places of one type around a point, with source and licence (done) |
| GET | `/api/nearby?lat=&lon=&radius=` | how many places of every type are around a point (done) |
| GET | `/api/open-data` | the Open Development Cambodia layers, from `data/odc/final/layers.json` (done) |
| GET | `/api/open-data/layers/:id` | one layer as GeoJSON (done) |
| GET | `/api/open-data/areas/:hexId?radius=` | the layers counted around a hexagon, from `data/odc/final/areas.json` (done) |
| GET | `/api/sources` | every place and layer source with its licence (done) |
| GET | `/api/suitability?type=&limit=5` | reads `data/domroy-data/final/business_areas.json` for the frozen types and `data/places/final/place_areas.json` for the others; returns the score and the **direct competitor count** |

`hexes.json` is `{ meta, hexes }`. Serve `meta.data_updated`, `meta.sources` and `meta.notes` too, so the UI can show the "Data updated" stamp, the attribution and the land-value note. Read the files once at startup.

## Listing validation (minimum marketplace, PARENT section 3a)
- lat/lon inside the Phnom Penh boundary; reject otherwise with a clear error
- `transaction_type` is rent or sale; `property_type` is one of house, apartment, land, shop_house, commercial
- price and size positive numbers; contact required
- `h3_id` (resolution 8) and `sangkat_id` computed on the server from the pin (point-in-polygon on `sangkats.geojson`). Ignore any value the client sends for them
- `status` defaults to `active`; only active listings are returned by search
- `created_at` and `updated_at` set by the server
- rate limit POST and PATCH; reject duplicates (same coordinates, price and contact)
- `is_demo` true for seeded sample data
- Never set or return a "verified" flag

## Limits for one visitor
The API answers `429 too_many` when one visitor (one internet address) sends too much. People on the same network count as one visitor, so each browser that passed the check for people (`12_security.md`) has its own limit, and there is a second one for the whole network. It is enough for 250 people who open the map in the same minute.

**Without the check**, a browser or a bot can only read, and everyone like that on one network shares one limit. Every change, Thida and owners' contacts answer `403 need_person`.

| What | Limit | Where |
|---|---|---|
| Reading (map, scores, listings) | One person 600 a minute, one network 12,000 | `backend/src/middleware/limits.ts` |
| Listing photos | One person 1,200 a minute, one network 20,000 | same file |
| Every change: sign-in, listings, alerts, questions | One person 60 a minute, one network 1,000 | same file |
| Checks for people | One network 1,000 an hour | `backend/src/middleware/person.ts` |
| Sign-in | One network 60 a minute, and 120 with Google | `backend/src/modules/auth/auth.ts` |
| New accounts | One network 300 an hour | same file |
| Questions to Thida | One person 6 a minute and 60 a day, everyone together 30 a minute | `backend/src/modules/thida/routes.ts` |
| Owners' contacts | One network 30 an hour, 100 a day | `backend/src/middleware/limits.ts` |
| Reset links and confirm links | 10 an hour each, and 5 emails an hour to one address | `backend/src/modules/auth/auth.ts`, `mail/mailer.ts` |
| Deleting an account | 5 tries a minute | `backend/src/modules/auth/auth.ts` |
| New listings | 5 an hour for each account | `backend/src/modules/marketplace/service.ts` |

`/api/health` and Telegram's webhook have no limit. The counts are in memory, so a restart sets them back to zero. The address comes from the header in `CLIENT_IP_HEADER`. Someone who calls the Render address directly may be able to fake that header, so this stops floods and simple scripts, not a planned attack. On our own server, nginx has limits too: `12_security.md`.

## Seed data
Script that loads 15–20 clearly labelled demo listings (`is_demo: true`) in real outer Sangkats, mixed rent and sale and property types. Never present them as real.

## LLM configuration
**Built for Thida: see `09_thida_ai.md`.** There is no `LLM_BASE_URL`, because it could get around the allowlist.

Env vars `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_DAILY_USD`. Check `LLM_PROVIDER` against the allowlist at startup (non-Chinese providers, and DeepSeek as the exception that the organizers allowed); if missing, not allowed, slow or invalid, return the deterministic template. Cache by evidence object. Keys only in env vars; `.env` stays git-ignored.

## After the hackathon (do not build now)
Accounts and login, moderation queue, photos, owner vs agent verification, reporting bad listings, radius search, rented/sold/expired/rejected statuses, payments, featured listings.

## Mock first
At checkpoint A, return contract-shaped fake JSON so the frontend can build in parallel.

## Acceptance tests
- [ ] Every endpoint has a test for success and for bad input
- [ ] Responses match PARENT.md contracts (schema test)
- [ ] `/analyze` for a Sen Sok point returns metrics in under 1 second
- [ ] A POSTed listing appears in GET after reload
- [ ] Invalid coordinates are rejected with a clear error
- [ ] `npm run check` passes
- [ ] Gap scores come from the data files or the scoring module, never from an LLM
- [ ] A POSTed listing gets `h3_id` and `sangkat_id` from its coordinates, not from the request body
- [ ] Inactive listings never appear in GET `/api/listings`
- [ ] Empty search returns an empty array and the search mode, not an error
- [ ] `/api/explain` returns the template when no LLM key is set or the provider is not allowlisted

## Deploy
Free tier host, set env vars, enable CORS for the frontend domain only. Redeploy daily from `main`. Add the public URL to PARENT.md.

## Agent prompt template
> Implement `<endpoint>` in Express + TypeScript. Spec: `<PARENT section 5 row>`. Add Vitest + Supertest tests first. Do not touch unrelated files. Run `npm run check` and show failures. Do not add packages without telling me why.

## Risks
Scope creep into auth, photos or moderation (after the hackathon only). Cold starts on free hosting, so ping before the demo. Database outage, so keep a JSON fallback for listings.
