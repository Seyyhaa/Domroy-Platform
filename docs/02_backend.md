# 02_backend.md: Backend API and database (child of PARENT.md)

**Owner:** Eang Lang · **Delivers by:** mock API at checkpoint A, real endpoints at B, listings at C

**Status (20 Dec):** scaffold merged (PR 1: Express 5 + TypeScript strict, ESLint, Prettier, Vitest + Supertest, `GET /api/health`). Real `data/clean/hexes.json` is ready (PR 2), so the API can read real data from the start instead of a mock for hexes.

## Goal
An Express + TypeScript API on MongoDB that serves hex data, point analysis, Top-5 recommendations, and listings, exactly as defined in PARENT.md section 5.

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
| GET | `/api/recommend?vertical=&limit=5` | calls the scoring module from `04_scoring_ai.md`, returns score breakdown |
| GET | `/api/listings?hex_id=&usage=` | listings in or near the hex |
| POST | `/api/listings` | validate and save (MUST: no login) |
| POST | `/api/reports` | SHOULD |
| GET | `/api/health` | for deploy checks (done) |
| GET | `/api/place-types` | proposed, Business finder: reads `place_types.json`, returns grouped types (`cafe` + `coffee_shop` as one "cafe") |
| GET | `/api/opportunity?type=&limit=5` | proposed, Business finder: calls the opportunity score in `04_scoring_ai.md` using `hexes.json` and `hex_place_counts.json`, returns score breakdown |

`hexes.json` is `{ meta, hexes }`. Serve `meta.data_updated`, `meta.sources` and `meta.proxy_fields` too, so the UI can show the "Data updated" stamp, attribution and the land-price estimate note. Do not load `places.csv` (5.7 MB) at request time; use the per-hex counts.

## Listing validation
- lat/lon inside the Phnom Penh boundary
- price and size positive numbers; type is rent or sale
- contact required; never exposed in list responses except as the lister allowed
- rate limit POST; reject duplicates (same coordinates, price and contact)
- `is_demo` true for seeded sample data

## Seed data
Script that loads 15–20 clearly labelled demo listings in real outer Sangkats. Never present them as real.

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

## Deploy
Free tier host, set env vars, enable CORS for the frontend domain only. Redeploy daily from `main`. Add the public URL to PARENT.md.

## Agent prompt template
> Implement `<endpoint>` in Express + TypeScript. Spec: `<PARENT section 5 row>`. Add Vitest + Supertest tests first. Do not touch unrelated files. Run `npm run check` and show failures. Do not add packages without telling me why.

## Risks
Scope creep into auth/photos (SHOULD/COULD only). Cold starts on free hosting, so ping before the demo. Database outage, so keep a JSON fallback for listings.
