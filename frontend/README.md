# frontend

Location intelligence and property discovery for Cambodia. Next.js (App Router), TypeScript, Tailwind CSS. Design rules are in `DESIGN.md`.

Needs Node.js 20.9 or newer.

```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build
npm run check      # typecheck only for now, no lint or tests yet
```

## Where things are

- `src/app`: one folder per page. `(auth)` and `(workspace)` only group pages, they don't appear in the address
- `src/app/layout.tsx`: fonts, page titles and theme
- `src/app/globals.css`: color tokens and theme
- `src/views`: the workspace and sign in screens. Don't rename this folder to `pages`: Next.js would treat every file in it as a page
- `src/workspace`: the Explore map (Leaflet, or Google Maps with a key)
- `src/components`: homepage, shared app parts and UI parts in shadcn/ui style
- `src/data/engine.ts`: sample data and scoring. The API's sample data is made from this file
- `src/data/chat-rules.ts`: how the assistant reads a question, shared with the API
- `src/lib/api.ts`, `src/lib/sync.ts`: calls to the API
- `src/lib/store.ts`: saved state, kept in localStorage
- `src/lib/routes.ts`: `useGo()` for moving between pages, and support for old `#` links

## English and Khmer

Every text goes through `tr("English text")` from `src/lib/i18n.ts`. The Khmer is in `src/lib/km.ts`.

- To correct a translation, edit only the Khmer side in `km.ts`
- To add new text, write `tr("New text")` and add `"New text": "..."` to `km.ts`. Until you do, it shows in English
- For numbers and names, use `tr("{0} competitors", count)` and keep `{0}` in the Khmer

Everything runs on sample data. There is no database, real sign in or live AI yet.

## Working with the backend

The backend runs on port 3000 and allows calls from `http://localhost:5173`, so this app runs on 5173. It uses the API when `NEXT_PUBLIC_API_URL` is set in `.env.local`, and sample data otherwise. See `docs/06_integration.md`.

Spec: `docs/03_frontend.md`. API contract: `docs/PARENT.md` section 5.
