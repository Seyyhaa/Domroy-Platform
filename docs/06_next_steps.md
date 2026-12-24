# 06_next_steps.md: From here to a full build (child of PARENT.md)

**Owner:** Kruy Seyha · **Written:** 24 Dec 2026, 09:00 · All times are Phnom Penh time.

## 1. The short version

1. **The data is ready, the backend is almost empty, and the frontend shows invented numbers.** The core of the pitch, the clinic and school gap map and the Top 5, is not in the app yet.
2. **So the order is:** put it online, show the real data, then database, sign-in and listings.
3. **Freeze features on 24 Dec at 21:00.** After that, only fixes.
4. **Sign-in is planned for today with a cut-off at 20:00.** If it is not working by then, the app ships without posting. The map and scores never need an account, so the demo still works.

Where this file differs from `02_backend.md` or `03_frontend.md`, follow this one.

Labels used below: **MUST** = before 25 Dec 20:00. **SHOULD** = only if every MUST works. **LATER** = after the hackathon.

## 2. Where we are (checked 24 Dec)

| Part | State | What is missing |
|---|---|---|
| Data and scores | **Done.** `validate.py` passes every check. Real open data for 804 hexes | A Khmer reader's approval; school site 1 is unconfirmed |
| Backend | Works, with one endpoint: `/api/health`. 2 tests pass | Every other endpoint, database, sign-in |
| Frontend | 20 pages, English and Khmer, builds without errors | It makes **no API calls**. No gap map, no Education/Healthcare switch, no Top 5 |
| Sign-in | Screens only. Any password works, and visitors start signed in as "Sokha Dara" | Real accounts |
| Hosting and CI | No workflow or hosting config in the repo | Both |

### Invented content that has to go

**Done on 24 December.** The original screens are back in their original design, on the open data. This table shows what was wrong before.

| Now | File | Change |
|---|---|---|
| Scores, demand, access and people for 8 areas | `src/data/engine.ts`, `sample.ts`, `src/workspace/data.ts` | Replace with the API |
| Random shops, some under real brand names such as Starbucks | `src/workspace/data.ts` | Real places from `businesses.csv` |
| Star ratings | competitors, analysis, reports, assistant | **Remove.** No open source has them |
| People per hour and "foot traffic" | analysis, reports, assistant, homepage | **Remove.** No open source has them |
| "Verified" badges and filter | marketplace, listing cards, homepage | **Remove** |
| Minimart, gym and hair salon | category picker | **Remove.** We have scores only for coffee shops and restaurants |
| "Street counts" named as a source | `engine.ts` | Replace with the real sources and licences |

### Map background: done, no key needed

CARTO needs a key since 25 September 2026, so the map no longer depends on it. It tries these in order, and changes by itself when one does not work:

1. **OpenStreetMap's own tiles.** The [policy](https://operations.osmfoundation.org/policies/tiles/) allows normal viewing with attribution, but lets them block a site without notice. A blocked site gets an "Access blocked" picture, which the app checks for.
2. **CARTO**, only when `NEXT_PUBLIC_CARTO_KEY` is set.
3. **[OpenFreeMap](https://openfreemap.org).** OpenStreetMap data, no key, no account, no request limit, commercial use allowed.
4. **Rivers and main roads** drawn from our own open data.

## 3. What "all real data" means here

| Content | Source | Real? |
|---|---|---|
| People and children | WorldPop 2025 | Yes, a model estimate |
| Clinics, hospitals, schools | OpenStreetMap, Overture, Open Development Cambodia | Yes |
| Coffee shops, restaurants, pharmacies | Overture | Yes |
| Gap scores, Top 5, business scores | Calculated from the above, frozen 23 Dec | Yes |
| **Listings** | **None of our open sources has rental or sale listings** | **No: invented examples, always labelled "Demo data"**, until real owners post |

Rules that keep it true:
- The app reads scores only from the frozen files. No score is written in the frontend or calculated in the backend.
- A missing value shows "no data", never 0 and never a guess.
- Every map shows its attribution: © OpenStreetMap contributors, the background in use (OpenFreeMap © OpenMapTiles, or © CARTO), Overture Maps Foundation, WorldPop, Open Development Cambodia.
- CI fails if a frozen score changes (section 10).

## 4. Target structure

```
browser ──> Next.js on Vercel ──/api/* rewrite──> Express on Render ──> MongoDB Atlas
                 │                                     │
                 └─ copy of the frozen files           └─ data/clean + data/domroy-data/final
                    (used if the API is down)              (read once at startup)
```

- **Keep the chosen stack:** Next.js, Express, MongoDB. Changing it now would cost the deadline.
- **The rewrite matters.** The browser sees one address, so the sign-in cookie is first-party. With two separate addresses, browsers that block third-party cookies would break sign-in.
- **Open data stays in files, user data goes in the database.** The scores are frozen and versioned in Git, so a database copy would add a way for them to drift.
- **The frontend keeps a copy of the frozen files.** A prebuild script copies `hexes.geojson` and `top5.json` into `frontend/public/data`. If the API does not answer in 5 seconds, the map and Top 5 use the copy.

Backend folders, one per engine, so features can grow without touching each other:

```
backend/
  src/
    config/env.ts            checks environment variables at startup
    data/load.ts             reads the frozen files once and checks their shape
    db/client.ts
    modules/
      infrastructure/        hexes, analyze, recommend
      business/              place types, suitability, places
      marketplace/           listings
      explain/               template text; optional AI later
      auth/                  sign-in setup, requireUser, requireRole
    middleware/              errors, rate limits, request log
    app.ts   index.ts
  migrations/                numbered database changes
  scripts/                   seed demo listings, create an admin
  tests/
```

Inside a module, `routes.ts` handles the request, `service.ts` holds the rules and `repo.ts` talks to the database. **`marketplace` never imports the score modules, and they never import it.** A lint rule can enforce this.

## 5. Sign-in and roles

**This changes the plan.** PARENT section 3a had no accounts before the hackathon. The team lead asked for them on 24 Dec.

### Who can do what

| Action | Visitor | user | landlord | broker | admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Map, scores, Top 5, browse listings | ✓ | ✓ | ✓ | ✓ | ✓ |
| Post a listing; edit or deactivate **own** listings | | | ✓ | ✓ | ✓ |
| Change any listing | | | | | ✓ |
| Save areas and listings to the account (LATER) | | ✓ | ✓ | ✓ | ✓ |

- **Judges never meet a sign-in wall.**
- People choose user, landlord or broker themselves. This is a self-description, not proof, so the app never shows it as verified.
- **admin can never be chosen or sent by the browser.** Only `scripts/make-admin.ts` sets it.
- Landlord and broker have the same rights now. Later a broker can post for several owners.

### How to build it (MUST)

Use **Better Auth** rather than writing our own password code. It has an [Express setup](https://better-auth.com/docs/integrations/express) and a [MongoDB adapter](https://better-auth.com/docs/adapters/mongo), hashes passwords with scrypt, and keeps sessions in the database, so signing out really ends them.

- [ ] Install `mongodb@7`, not the newest. Version 8 came out today and Better Auth 1.7 accepts only 6 or 7.
- [ ] Mount the handler at `/api/auth/*splat` **before** `express.json()`. The other order breaks sign-in.
- [ ] Set the base URL and `trustedOrigins` to the public frontend address, and leave localhost out in production.
- [ ] Add `role` as an extra user field with default `user` and `input: false`, so sign-up cannot set it. **Write a test that tries to sign up as admin.**
- [ ] Add `PATCH /api/me/role`, which accepts only `user`, `landlord` or `broker` and refuses to change an admin.
- [ ] Set the shortest password to 15 characters and suggest a short sentence. [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) calls anything shorter weak when there is no second factor. The screen now says 8.
- [ ] Turn on sign-in rate limits. Check on the live site that the limit counts each visitor and not all of Vercel as one, because requests pass through two proxies.
- [ ] In the frontend, replace `src/lib/session.ts`, remove the demo user, and remove the "design demo" note.
- [ ] Hide "Forgot password" until we can send email.

**LATER:** email verification, password reset, Google sign-in, two-factor for admins, delete my account, broker organisations. The first two need an email service and a domain.

## 6. Database

### Collections

| Collection | When | Holds |
|---|---|---|
| `user`, `session`, `account`, `verification` | MUST | Made by Better Auth, plus our `role` |
| `listings` | MUST | See below |
| `saved_items` | LATER | user, kind (hex or listing), item id |
| `reports` | LATER | missing or closed place, or a bad listing |
| `enquiries` | LATER | message from a seeker to a listing's owner |
| `audit_log` | LATER | who changed what, for admins |

### `listings`

| Field | Type | Set by |
|---|---|---|
| `owner_id` | user id, empty for demo listings | server, from the session |
| `transaction_type` | `rent`, `sale` | form |
| `property_type` | `house`, `apartment`, `land`, `shop_house`, `commercial` | form |
| `price_usd`, `size_m2` | number above 0 | form |
| `location` | GeoJSON point, **longitude first** | server, from the pin |
| `h3_id`, `sangkat_id` | string | server, from the pin |
| `contact` | string | form |
| `status` | `active`, `inactive` | owner |
| `is_demo` | true or false | server only |
| `created_at`, `updated_at` | date | server |

The API still returns `lat` and `lon`, as in PARENT section 5. The frontend types "Shophouse", "Office" and "Retail" become `shop_house` and `commercial`.

Indexes: `location` (2dsphere), `h3_id + status + created_at`, `sangkat_id + status + created_at`, and `owner_id + updated_at`.

### Migrations

MongoDB has no fixed schema, so we add the discipline ourselves with `migrate-mongo`.

1. Every change is a numbered file in `backend/migrations/` with an `up` and a `down`. Never edit one that has run on the live database.
2. The first migration creates `listings` with its checks and indexes.
3. Better Auth makes its own indexes, so do not write migrations for its collections.
4. Run `npm run migrate` before each deploy, not when the server starts.
5. Use separate databases for development, tests and production.

**Know the free tier:** [0.5 GB, 500 connections and 100 operations a second](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations.md), and backups only as a private preview. Export the data every week with `mongodump`. Move to a paid tier before real owners depend on it.

## 7. Backend API

| Endpoint | Priority | Reads | Note |
|---|---|---|---|
| `GET /api/hexes?vertical=clinic\|school` | MUST | `hexes.json` | with `meta` for the date and attribution |
| `GET /api/recommend?vertical=&limit=5` | MUST | `top5.json` | **Keep the file's order.** Never sort hexes by gap score |
| `GET /api/analyze?lat=&lon=&radius=` | MUST | `areas.json` | see below |
| `GET /api/listings` | MUST | database | active only; says whether it searched by hex or Sangkat |
| `POST /api/listings` | MUST | database | landlord, broker or admin |
| `PATCH /api/listings/:id` | MUST | database | owner or admin |
| `GET /api/me/listings` | MUST | database | includes inactive |
| `PATCH /api/me/role` | MUST | database | section 5 |
| `GET /api/suitability?type=&limit=5` | SHOULD | `business_areas.json` | always returns the competitor count |
| `GET /api/place-types` | SHOULD | `data/places/final/place_types.json` | types with thin data have no score |
| `GET /api/explain` | SHOULD | frozen files | template first, AI later |

**`/api/analyze` is a lookup, not a calculation.** Find the hex that contains the point and return its record from `areas.json`, which already has 500 m, 1 km and 2 km. Adding up hexes inside a circle, as `02_backend.md` says, would give different numbers from the slides. The UI must say the figures are measured from the centre of the hexagon.

Rules for every endpoint:
- Check all input with `zod`. Unknown fields such as `is_demo` or `owner_id` are refused.
- Errors always look the same: `{ "error": { "code": "...", "message": "..." } }`.
- Take the owner from the session, never from the request.
- Reject pins outside Phnom Penh.
- Return the `business_areas.json` record for one hex, never the whole 4 MB file.
- Compress responses. `hexes.geojson` drops from 450 KB to 59 KB.

## 8. Frontend

One file, `src/lib/api.ts`, makes every request and holds the response types. No screen calls `fetch` itself.

| Screen | Before 25 Dec | Work |
|---|---|---|
| Explore | **MUST** | Hex layer by gap score, Education/Healthcare switch, legend, attribution, Top 5 panel, tap for numbers |
| Listings and My properties | **MUST** | Real API, separate panel, "Demo data" badge, no "verified" |
| Sign in, Sign up | **MUST** | Section 5 |
| Methodology and limits | **MUST** | New page from PARENT section 1b |
| Homepage | **MUST** | Remove foot traffic, ratings and "verified"; use the real figures |
| Competitors, Compare | SHOULD | **Done**, original design with open data |
| Analysis, Overview | SHOULD | **Done**, original design with open data |
| Reports, Projects | LATER | **Done**, original design with open data |
| Assistant | DONE | Thida answers from the open data with a language model, or with fixed rules when it is off (`09_thida_ai.md`) |
| Settings | MUST | Keep language and theme, hide the rest |

**Hide means:** remove the link and send the address to `/explore`. Keep the code.

Also:
- Hide the free-draw area tool. The frozen data answers by hexagon, not by drawn shape.
- Show the Khmer Top 5 text with "draft translation" until `khmer_approved_by` is set.
- Commit `frontend/package-lock.json`. Without it, every install can get different versions.

## 9. Listings marketplace

- **MUST:** a seed script loads the 14 invented examples in `data/domroy-data/demo/listings.json`, with `is_demo: true`, no owner, and "Example only" as the contact, never a phone number. Running it twice must not make duplicates.
- **MUST:** a listing posted by a real person shows "Posted by a user, not checked by Domroy".
- **MUST:** the form warns that the contact will be public.
- **MUST:** at most 5 new listings per account per hour, and an admin can deactivate any listing.
- **Never** let a listing, a payment or a role change a score or the Top 5 order.
- **LATER, in this order:** report a listing, admin review queue, photos, private enquiries instead of public contacts, more statuses, labelled featured listings, payments.

## 10. Practices that let it keep growing

| Practice | MUST now | LATER |
|---|---|---|
| **CI** | GitHub Actions on every PR: backend `npm run check`, frontend `npm run check` and build, `validate.py` | Block merging when red, preview deploys |
| **Backend tests** | Each endpoint: one success, one bad input. Plus the security tests below | Coverage of every rule |
| **Data test** | The API's Top 5 equals `top5.json`: 14,104 people for clinic site 1, 3,448 children for school site 1 | A check on every data release |
| **Frontend tests** | PARENT section 10 by hand, on a phone | Playwright for the demo path, ESLint |
| **Settings** | `env.ts` stops the server if a variable is missing; names in `.env.example` | Staging environment |
| **Security** | `helmet`, rate limits, HTTPS, secrets only at the host | Dependency alerts, outside review |
| **Errors** | JSON log line per request, without passwords or contacts | Error tracking, uptime alerts |
| **Git** | One branch per task, small PRs, one reviewer | Release tags |

**Security tests that must pass before posting goes live:**
- [ ] A visitor cannot post, and a `user` cannot post.
- [ ] A landlord cannot change another person's listing.
- [ ] Nobody can become admin through sign-up or `PATCH /api/me/role`.
- [ ] A request cannot set `owner_id`, `is_demo`, `h3_id` or `sangkat_id`.
- [ ] An inactive listing is not shown to other people.

Use Node 22 everywhere and set `engines` to match, because the current `helmet` needs it.

**New environment variables:** `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATA_DIR` (backend); `API_ORIGIN`, `NEXT_PUBLIC_CARTO_KEY` (frontend). `MONGODB_URI` exists already.

## 11. Hosting

| Part | Host | Settings |
|---|---|---|
| Frontend | Vercel | Root folder `frontend`. Rewrite `/api/*` to `API_ORIGIN` |
| Backend | Render free | **Leave the root folder empty**, because the API also needs `data/`. Build in `backend/` |
| Database | Atlas free | Own user for the app, with access to one database only |

**Biggest demo risk:** Render's free service [sleeps after 15 minutes without visitors and takes about a minute to wake](https://render.com/docs/free). Open the site 5 minutes before the pitch and keep it open. The copied files in section 4 also keep the map alive. A paid month removes the risk, and that is the team's choice.

## 12. Schedule

### Thursday 24 Dec

| Time | Eang Lang | Sophat Panhaseth | Lean Sokkong | Kruy Seyha |
|---|---|---|---|---|
| 09:00–10:30 | **Put both apps online as they are**; Atlas | CARTO key; hide the LATER screens | CI workflow; `data/load.ts` | Create the accounts; start slides |
| 10:30–13:00 | `/hexes`, `/recommend`, `/analyze` | Remove ratings, traffic, "verified" | Data tests; copy script for the frozen files | Playbook 1–3; interviews |
| 14:00–17:00 | Database, migration, listings API, seed | **Hex map, switch, legend, Top 5** | Connect Top 5 text; methodology page | Slides with real figures |
| 17:00–20:00 | **Sign-in and roles** | Sign-in screens; listing form | Security tests; Khmer check | Playbook 4–8 with the team |
| **20:00** | **Decision: does sign-in pass the security tests?** If not, switch posting off and hide sign-in | | | decides |
| **21:00** | **Feature freeze** | | | |
| 21:00–22:30 | Smoke test on two phones, fix list | together | together | together |

Checks: **13:00** real numbers come from the live API. **17:00** the gap map and Top 5 work on the public site. If the 17:00 check fails, everyone works on the map and sign-in moves to LATER.

### Friday 25 Dec

| Time | What |
|---|---|
| 09:00–11:00 | Fix bugs only. Check every figure on the slides against the files |
| 11:00–12:00 | Record the backup demo video |
| 13:00–15:30 | Finish the slides; rehearse twice, at 2:45 or less |
| **16:00** | **Submit the slides, one hour early (deadline 17:00)** |
| 17:00–18:30 | Smoke test the public site from a phone on mobile data |
| **19:00** | **Submit the public URL, one hour early (deadline 20:00). No deploys after this** |
| Evening | Playbook and signed AI invoice |

### Saturday 26 Dec: demo

Wake the site 5 minutes before, keep the tab open, have the video ready offline. Say "demo data" when showing listings.

**Drop in this order if late:** Compare and Competitors, business scores, posting and sign-in, `/api/explain`. **Never drop:** gap map, Top 5, tap for numbers, methodology page, public URL.

## 13. After the hackathon

| When | Goal | Work |
|---|---|---|
| Weeks 1–2 | **Safe for real people** | Email verification and reset, privacy page and terms, delete my account, staging, backups, Playwright, error tracking, always-on hosting |
| Weeks 3–4 | **Real listings** | Report button, admin review queue, photos, private enquiries; first 10 real landlords or brokers |
| Month 2 | **Stronger product** | Saved areas and reports from real numbers, AI explanations with the number check, more business types where the data is good enough |
| Month 3 | **Fresh data and income** | Repeatable data release, travel time by road, paid reports, labelled featured listings |

**Refreshing the open data:** run the pipeline, compare with the last release, have a person approve the changes, freeze it under a new date, then deploy. Never update scores live. When we need history or several cities, load each release into the database with a `dataset_version`.

**Before earning money, check the terms** for free hosting, CARTO tiles (free up to 1 million requests a month for commercial use) and the share-alike licences (OpenStreetMap's ODbL and some Open Development Cambodia data).

## 14. First tasks, one PR each

1. `ops/ci-and-deploy`: CI, both hosts, `/api` rewrite, frontend lock file
2. `frontend/remove-invented-data`: CARTO key, section 2 table, hidden screens
3. `backend/open-data-api`: loader, `/hexes`, `/recommend`, `/analyze`, tests
4. `frontend/gap-map-top5`: hex layer, switch, Top 5, tap for numbers, fallback copy
5. `backend/db-listings`: database, migration, listings API, seed
6. `backend/auth-roles`: sign-in, roles, security tests
7. `frontend/auth-listings`: sign-in screens, listing form, My properties
8. `frontend/methodology`: limits, sources and licences

PRs 1, 2 and 3 can start at the same time. PR 4 needs 3. PR 6 needs 5. PR 7 needs 5 and 6.
