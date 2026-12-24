# 06_integration.md: Frontend audit, API, chatbot and maps

What the website needs from data, how the API provides it, and how it was checked. Written 24 Dec 2026.

## Run it

```bash
npm run dev
```

Run this in the main folder. It needs Node 22.13 or newer. It creates the two settings files, installs packages, prepares the database, loads the sample data, and starts the API (port 3000) and the website (port 5173).

| Setting | File | Values |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | API address. Empty means sample data in the browser, with no backend |
| `NEXT_PUBLIC_CHAT_MODE` | `frontend/.env.local` | `mock` (default) or `api` |
| `NEXT_PUBLIC_MAP_PROVIDER` | `frontend/.env.local` | `mock` (default, Leaflet) or `google` |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | `frontend/.env.local` | Only for `google` |
| `PORT`, `CORS_ORIGIN`, `DATABASE_FILE`, `UPLOADS_DIR` | `backend/.env` | See `.env.example` |

Restart `npm run dev` after changing a setting.

---

## 1. Frontend audit

Location intelligence and property discovery for Phnom Penh, in English and Khmer, light and dark. This was read from the source code, so there is nothing to paste from the bundled `app.js`.

### Pages and their data

| Page | Interactions | Data |
|---|---|---|
| `/` homepage | Section links, theme and language menu | Its own three sample cards, fixed in the page |
| `/explore` | Search, radius, draw an area, layers, zoom, recenter, pick a point, details panel or phone sheet | Listings (API). Competitors and facilities (made in the browser) |
| `/marketplace` | Rent or sale, search, area, type, highest price, sort, verified only, saved only | Listings, saved items |
| `/marketplace/[id]` | Gallery, floor plan, save, add to project, message, analyze | One listing, similar listings, messages |
| `/my-properties`, `/new`, `/[id]/edit` | Five-step form, photos, draft, publish, edit, delete confirmation | Your listings, photos |
| `/analysis`, `/competitors`, `/compare`, `/reports` | Business type, radius, budget, tables, share, print | Scores worked out in the browser, plus listings inside the area |
| `/assistant`, "Ask Meakea" panel, floating chat | Suggested questions, answers with cards and map links | Chat |
| `/projects`, `/overview`, `/settings`, sign-in pages | Dialogs, preferences, clear data | This browser only |

### Contracts

| Interface | Needs | Comes from |
|---|---|---|
| Listing card | `id, title, type, price, deal, size, areaId, verified, photos[0]` or `imageUrl` | `GET /api/listings` |
| Card picture | Uploaded photo, then `imageUrl`, then the photo built into the app | `/uploads/*`, `/img/*`, `src/assets` |
| Filters | `deal, type, areaId, maxPrice, verified, q, sort` | All also work on the API |
| Map pin | `id, lat, lng, title, category, imageUrl, price, deal` | `GET /api/pins`, or listings through `listingPois()` |
| Illustrated maps | `x, y` (900 by 720, 84 units is about 1 km) | Every listing has both. `latlng.ts` and `geo.ts` convert |
| Heart button | Set of listing IDs | `/api/saved` |
| Message form | `listingId, message` | `POST /api/inquiries` |
| Chat | `reply, sources, suggestedListingIds, mapFocus, link` | `POST /api/chat` |

`img/office.jpg` is used for offices, `img/shopfront.jpg` for retail and `img/shophouse.jpg` for shophouses.

**Fixed during the audit:** the property pins on Explore Map were random prices that matched no listing. They are now the real marketplace listings, and clicking one opens it. An area now shows only as many properties as it really has.

**Still made in the browser:** competitors, facilities, scores and footfall. The team's real data in `data/clean` should replace them.

---

## 2. API

Express and TypeScript, as in `02_backend.md`, with SQLite. All SQL is in `backend/src/db`, `backend/src/listings/repo.ts`, `backend/src/routes` and `backend/src/chat/reply.ts`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health`, `/api/health/ready` | The second also checks the database |
| GET | `/api/areas` | 8 areas with coordinates and scores for 6 kinds of business |
| GET | `/api/listings` | Filters: `deal, type, areaId, minPrice, maxPrice, minSize, maxSize, verified, q, ids, bbox`. Sort: `new, low, high, size`. Pages: `page`, `pageSize` (up to 100) |
| GET | `/api/listings/:id` | Drafts only for their owner |
| POST, PATCH, DELETE | `/api/listings`, `/api/listings/:id` | Only the browser that added a listing can change it. Up to 4 photos |
| GET | `/api/pins` | Same filters. `bbox` is `south,west,north,east` |
| GET, PUT, DELETE | `/api/saved`, `/api/saved/:id` | Per browser |
| GET, POST | `/api/inquiries` | Stored, never sent to anyone |
| POST | `/api/chat` | Rule-based, no AI model |
| GET | `/img/*`, `/uploads/*` | Sample and uploaded photos |

Tables: `areas`, `area_scores`, `chat_answers`, `listings`, `saved_listings`, `inquiries`.

Errors always look like this, and `fields` lists every problem at once:

```json
{ "error": { "code": "invalid", "message": "Some fields need fixing", "fields": { "price": "Must be a number" } } }
```

**No accounts yet.** Each browser makes a random ID and sends it as `X-Domroy-Client`. It works like a password for that browser's listings, so the API never returns it. Real accounts should replace it before launch.

### Chat

```json
POST /api/chat
{ "message": "office for rent under $1,500", "language": "en", "category": "coffee",
  "context": { "lat": 11.5523, "lng": 104.9256, "radius": 1000, "label": "BKK1" } }

{ "reply": "...", "intent": "property", "sources": ["Property listings"],
  "suggestedListingIds": ["p11", "p2"],
  "mapFocus": { "lat": 11.5669, "lng": 104.9226, "label": "Serviced office suite" },
  "link": { "label": "Open the marketplace", "route": "/marketplace" } }
```

The rules are in `frontend/src/data/chat-rules.ts`. The backend uses a copy. After changing the rules or the sample data, run `npm run seed:export` in `backend/`. `npm run verify` fails if the two differ.

### When the API is away

Pages use the sample data, the chat answers in the browser and says so, and new listings stay in the browser. Unsent listings and deletions are sent on the next visit. Changes to one item are sent one at a time, so fast clicks on a slow connection end in the right state.

---

## 3. Chatbot and map controls

| Where | Closed | Open |
|---|---|---|
| Explore, computer | First button in the map's own control column | Takes the place of the location details. The controls stay to its left |
| Explore, phone | Same column, above the sheet | Bottom sheet. Controls, Layers and map credits move up with it |
| Other pages, computer | Bottom-right corner | Window in the corner |
| Other pages, phone | Bottom-right corner | Full screen |

- **On Explore** the button and the controls share one layout column, so they can't overlap.
- **On other pages** maps scroll under the corner. The chat measures every element marked `data-map-controls` and moves left of it, or above it. Mark any new map buttons the same way.
- Picking a place, opening Layers on a phone, or drawing an area closes the chat. "Ask Meakea" and the floating chat are never open together.
- `--map-bottom` in `Workspace.tsx` holds the sheet height, and everything at the bottom of the map uses it.

Stacking on Explore: map 0, side panel 10, controls and layers 20, top bar 25, phone sheet 30. Elsewhere: chat button 35, chat window 40, full-screen chat 50.

There is no fullscreen button today. If you add one, put it in the same column.

---

## 4. Google Maps

Set `NEXT_PUBLIC_MAP_PROVIDER=google` and a key. `MapCanvas.tsx` picks the map, and both maps take the same `MapProps`.

In Google Cloud: enable billing, enable the Maps JavaScript API, limit the key to your website's address and that one API, and set a daily quota. The key is visible in the browser, so these limits are what protect it.

| Problem | What happens |
|---|---|
| No key | Google is never contacted. Standard map with a short message |
| Script blocked, or no answer in 10 seconds | Standard map with a short message |
| Key refused, site not allowed, billing off | Google calls `gm_authFailure`, then the same |
| Quota used up | Found when Google puts its error box on the map, then the same |
| Standard map tiles also blocked | Commune borders stored in the app, with pins and controls working |

The small illustrated maps on other pages never use Google.

---

## 5. Verification

Two full rounds with no failures on 24 Dec 2026 in Chrome, on 10 screen sizes from 360x640 to 1920x1080.

| Area | Check | Result |
|---|---|---|
| API | 28 tests: filters, pages, create, edit, delete, ownership, photos, CORS, limits, bad input | Pass (see note 1) |
| Database | Setup runs twice without changing people's data | Pass |
| Frontend with API | 26 steps with two visitors: cards, filters, publish with photo, pin on the map, message, save, unpublish, delete | Pass |
| API stopped and restarted | Sample data shows, chat answers, unsent changes arrive later | Pass |
| Slow or broken connection | 16 checks: fast repeated clicks, delete while sending, error 500, no answer, blocked storage, old saved data, drafts, clear data, script injection, keyboard only | Pass |
| Chat | 2,160 questions (English and Khmer, 8 areas, 6 businesses): browser and API answers are identical | Pass (run once) |
| Explore overlap | Every control, 5 points each, in up to 5 states, both languages | Pass |
| Embedded maps | 12 pages scrolled in 60-pixel steps, chat open and closed | Pass |
| Map actions | Zoom, recenter, pick, draw, layers, with the chat open | Pass |
| Google mode | Drawing, 14 pins, and 4 kinds of failure | Pass (see note 2) |

**Notes, still to check on a computer with internet:**
1. Packages couldn't be installed where this was tested. The API tests ran through small stand-ins for Vitest and Supertest, the pages through a stand-in for Next.js, and ESLint didn't run. `npm run verify` runs the real ones.
2. Google Maps was tested with a stand-in script, not a real key.
3. A Khmer reader should check the new Khmer text.

---

## 6. Decisions for the team

1. **Database.** The plan says MongoDB. This uses SQLite, which needs no server or account. Many free hosts erase files on every restart, so a deployed SQLite database can lose new listings.
2. **Listing shape.** `PARENT.md` section 5 defines `transaction_type`, `property_type` (five types), `price_usd`, `size_m2`, `h3_id` and `sangkat_id`. This API uses the website's current shape, because the cards and filters need it. Both use the path `/api/listings`.
3. **Trust rules.** `PARENT.md` section 6b says no "verified" badge, ratings or footfall. The website still shows all three.
4. **Not built here:** `/api/hexes`, `/api/analyze`, `/api/recommend`, `/api/explain`, `/api/reports`, `/api/place-types`, `/api/suitability`.
