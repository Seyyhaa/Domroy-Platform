# backend

Express + TypeScript (strict) REST API. Spec: `docs/02_backend.md`. Contracts: `docs/PARENT.md` section 5.

## Run it

```bash
cd backend
npm install
npm run dev               # http://localhost:3000/api/health
```

That is enough for the map and scores. For accounts and listings, copy `../.env.example` to `.env`, fill it in, and run:

```bash
npm run migrate
npm run seed:demo
```

The database must be a replica set. MongoDB Atlas always is, also on the free plan.

## Scripts

| Command                         | What it does                                                      |
| ------------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                   | Start the API and restart on file changes                         |
| `npm run check`                 | Typecheck + lint + format check + tests. **Run before every PR.** |
| `npm test`                      | Tests only (Vitest + Supertest)                                   |
| `npm run format`                | Fix formatting with Prettier                                      |
| `npm run build` / `npm start`   | Compile to `dist/` and run it (for deploys)                       |
| `npm run migrate`               | Bring the database up to date                                     |
| `npm run seed:demo`             | Add the demo listings. Safe to run twice                          |
| `npm run make-admin -- <email>` | Make an existing account an admin                                 |

The tests start their own MongoDB, which is downloaded the first time. To use one you already run, set `TEST_MONGODB_URI`.

## Layout

```
src/app.ts        puts the parts together
src/index.ts      starts the server
src/data/         reads the open data once, at the start
src/modules/      infrastructure (gap scores), business, explain, auth, marketplace, alerts
src/middleware/   errors, logging, limits for one visitor, and refusing changes sent from other websites
migrations/       database changes, one file each. Never edit one that already ran live
tests/
```

Scores are read from the files and never calculated here. `marketplace` never touches scores. Telegram alerts: `docs/08_telegram_alerts.md`.

Write the test first, then the endpoint. Each endpoint needs a success test and a bad-input test.
