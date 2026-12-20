# backend

Express + TypeScript (strict) REST API. Spec: `docs/02_backend.md`. Contracts: `docs/PARENT.md` section 5.

## Run it

```bash
cd backend
npm install
cp ../.env.example .env   # then fill in real values
npm run dev               # http://localhost:3000/api/health
```

## Scripts

| Command                       | What it does                                                      |
| ----------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                 | Start the API and restart on file changes                         |
| `npm run check`               | Typecheck + lint + format check + tests. **Run before every PR.** |
| `npm test`                    | Tests only (Vitest + Supertest)                                   |
| `npm run format`              | Fix formatting with Prettier                                      |
| `npm run build` / `npm start` | Compile to `dist/` and run it (for deploys)                       |

## Layout

```
src/app.ts      builds the Express app (routes go here or in src/routes/)
src/index.ts    starts the server
tests/          one *.test.ts file per endpoint
```

Write the test first, then the endpoint. Each endpoint needs a success test and a bad-input test.
