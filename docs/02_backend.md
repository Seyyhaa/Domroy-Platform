# 02_backend.md: Backend API and database (child of PARENT.md)

**Owner:** Eang Lang · **Delivers by:** mock API at checkpoint A, real endpoints at B, listings at C

**Status (20 Dec):** scaffold merged (PR 1: Express 5 + TypeScript strict, ESLint, Prettier, Vitest + Supertest, `GET /api/health`). Real `data/clean/hexes.json` is ready (PR 2), so the API can read real data from the start instead of a mock for hexes.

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
| GET | `/api/analyze?lat=&lon=&radius=` | aggregates hexes within radius (1, 2 or 3 km) |
| GET | `/api/recommend?vertical=&limit=5` | calls the scoring module from `04_scoring_ai.md`; returns factor values, score, reason; deterministic tie-break |
| GET | `/api/explain?engine=&id=` | builds the evidence object, returns LLM text or the deterministic template, plus which one was used |
| GET | `/api/listings?h3_id=` or `?sangkat_id=` | **active** listings in that cell or Sangkat; filters `transaction_type`, `property_type`, `min_price`, `max_price`, `min_size`, `max_size`; response says which search mode was used |
| POST | `/api/listings` | validate and save (MUST: no login); server derives `h3_id` and `sangkat_id` from lat/lon |
| PATCH | `/api/listings/:id` | set `status` to `active` or `inactive` (MUST, no login for the hackathon) |
| POST | `/api/reports` | SHOULD |
| GET | `/api/health` | for deploy checks (done) |
| GET | `/api/place-types` | SHOULD: reads `place_types.json`, returns grouped types (`cafe` + `coffee_shop` as one "cafe") |
| GET | `/api/suitability?type=&limit=5` | SHOULD: business suitability from `04_scoring_ai.md` using `hexes.json` and `hex_place_counts.json`; returns factors and the **direct competitor count** |

`hexes.json` is `{ meta, hexes }`. Serve `meta.data_updated`, `meta.sources` and `meta.proxy_fields` too, so the UI can show the "Data updated" stamp, attribution and the land-price estimate note. Do not load `places.csv` (5.7 MB) at request time; use the per-hex counts.

## Listing validation (minimum marketplace, PARENT section 3a)
- lat/lon inside the Phnom Penh boundary; reject otherwise with a clear error
- `transaction_type` is rent or sale; `property_type` is one of house, apartment, land, shop_house, commercial
- price and size positive numbers; contact required
- `h3_id` (resolution 8) and `sangkat_id` computed on the server from the pin (point-in-polygon on `sangkats.json`). Ignore any value the client sends for them
- `status` defaults to `active`; only active listings are returned by search
- `created_at` and `updated_at` set by the server
- rate limit POST and PATCH; reject duplicates (same coordinates, price and contact)
- `is_demo` true for seeded sample data
- Never set or return a "verified" flag

## Seed data
Script that loads 15–20 clearly labelled demo listings (`is_demo: true`) in real outer Sangkats, mixed rent and sale and property types. Never present them as real.

## LLM configuration
Env vars `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_BASE_URL`. Check `LLM_PROVIDER` against an allowlist of non-Chinese providers at startup; if missing, not allowed, slow or invalid, return the deterministic template. Cache by evidence object. Keys only in env vars; `.env` stays git-ignored.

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
