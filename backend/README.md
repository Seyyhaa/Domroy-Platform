# backend

Express + TypeScript (strict) REST API. Spec: `docs/02_backend.md`. Endpoints and settings: `docs/06_integration.md`. Needs Node 22.13 or newer.

## Run it

```bash
cd backend
npm install
cp ../.env.example .env
npm run dev               # http://localhost:3000/api/health
```

## Scripts

| Command                       | What it does                                                      |
| ----------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                 | Start the API and restart on file changes                         |
| `npm run check`               | Typecheck + lint + format check + tests. **Run before every PR.** |
| `npm test`                    | Tests only (Vitest + Supertest)                                   |
| `npm run db:setup`            | Create or update the database and load the sample data            |
| `npm run seed:export`         | Copy sample data and chat rules from the frontend                 |
| `npm run format`              | Fix formatting with Prettier                                      |
| `npm run build` / `npm start` | Compile to `dist/` and run it (for deploys)                       |

## Layout

```
src/app.ts      builds the Express app
src/index.ts    starts the server
src/routes/     one file per group of endpoints
src/listings/   listing queries, types and photo files
src/chat/       rule-based assistant (rules.ts is a copy, see below)
src/db/         SQLite, migrations and sample data loader
src/http/       errors, validation, CORS, rate limits
seed/           sample data, made by "npm run seed:export"
tests/          one *.test.ts file per group of endpoints
```

The sample data and chat rules come from `frontend/src/data`. After changing them there, run `npm run seed:export` here.

Write the test first, then the endpoint. Each endpoint needs a success test and a bad-input test.
