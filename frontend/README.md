# frontend

The Domroy website. Next.js (App Router), TypeScript, Tailwind CSS, Leaflet. Design rules are in `DESIGN.md`.

Needs Node.js 22 or newer, and the API running on port 3000 (see `backend/README.md`).

```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build
npm run check      # typecheck
```

Settings go in `.env.local`. Copy `.env.example`.

## How it gets data

- The browser only calls `/api/...` on this website. `next.config.ts` passes it on to the API at `API_ORIGIN`, so sign-in cookies work without extra setup
- Every request goes through `src/lib/api.ts`
- `npm run data` copies the frozen files from `data/` to `public/data`. It runs before `dev` and `build`. When the API doesn't answer in 5 seconds, the map and the Top 5 use this copy
- Numbers in the page text come from `src/data/facts.json`. The build stops if they differ from the frozen data

## Where things are

- `src/app`: one folder per page. `(auth)` and `(workspace)` only group pages, they don't appear in the address
- `src/app/globals.css`: color tokens, theme and map colors
- `src/workspace`: the Explore map. `Workspace.tsx` is the screen, `LocationPanel.tsx` the card on the right, `data.ts` the areas and places, `layers.ts` the score steps
- `src/views`: the other screens. Don't rename this folder to `pages`: Next.js would treat every file in it as a page
- `src/components`: homepage, shared app parts and UI parts in shadcn/ui style
- `src/lib/session.ts`: who is signed in

A new shop type needs no change here: the list comes from `/api/place-types`.

## Only real data

The original design stays as it is. Only the data behind it is real. The score on Explore is the "room to compete" score of the chosen business, or the gap score when a gap layer is on. `scripts/example-area.mjs` writes the example area on the homepage from the open data.

Overview, analysis, competitors, compare, reports and projects keep their original design and read everything through `src/data/engine.ts`, which only collects answers from the API. Scores are never calculated there. A figure without an open source shows "No data".

- No open data has ratings, people passing by or an access score. Their blocks show the data source, people living nearby and "No data"
- The small maps draw the real rivers and roads from `public/data/basemap.json`
- The eight areas in `src/data/areas.json` are each measured from the middle of one Sangkat. The build checks them
- The only invented content is the example listings. They come from the API with `is_demo` and always show "Demo data"

Reports download as PDF or Excel, in the current language, from `src/lib/report-file.ts`. The browser makes both files, so nothing is sent to the server. The PDF needs its own font files in `public/fonts` (Kantumruy Pro, regular and bold, open font licence), because it can't use the web fonts of the page.

## Thida, the assistant

Thida answers in the chat on every page and at `/assistant`. When the API has a key for a language model, the model writes the answer from our data (`docs/09_thida_ai.md`). Otherwise fixed rules read the question and fill fixed sentences with numbers from the API and the frozen data.

- `src/data/thida-words.ts`: the words and area names she understands. Add new ones here
- `src/lib/thida-ai.ts`: answers from the language model, with their cards and sources
- `src/lib/thida.ts`: answers from the fixed rules. `src/lib/thida-chat.ts`: the conversation, kept in the browser tab only
- `src/assets/thida.svg`: her picture, an original drawing

A map screen calls `onShowOnMap` from `src/lib/map-link.ts` to move to the area she shows. Without it, the page loads again at that area.

## English and Khmer

Every text goes through `tr("English text")` from `src/lib/i18n.ts`. The Khmer is in `src/lib/km.ts`.

- To correct a translation, edit only the Khmer side in `km.ts`
- To add new text, write `tr("New text")` and add `"New text": "..."` to `km.ts`. Until you do, it shows in English
- For numbers and names, use `tr("{0} competitors", count)` and keep `{0}` in the Khmer
- The part marked DRAFT still has to be checked by a Khmer reader

API contract: `docs/PARENT.md` section 5. Putting it online: `docs/07_deploy.md`.
