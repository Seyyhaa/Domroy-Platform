# 03_frontend.md: Map UI and user flow (child of PARENT.md)

**Owners:** Sophat Panhaseth (design) + Eang Lang (implementation) · **Delivers by:** screens at A, real data at B, full flow at C

**Status (24 Dec):** built in PR 7. Changed from this file: adding a listing needs a landlord or broker account. Simulate and report facility are not built.

## Goal
A clear, fast, mobile-friendly map app that makes the demo story obvious to a non-technical judge.

## Demo story the UI must support
Open the map → switch between Education and Healthcare gap layers → click a spot in an outer Khan for metrics → open Top-5 → open the top area and read its explanation → in a **separate listings panel**, see active listings there with "Demo data" labels → open one listing → add a listing.

Second engine (SHOULD): pick Coffee shop → see the business score per hex → each shows residents nearby and the **direct competitor count**.

## The one rule for layout
Scores and listings answer different questions. Show them in **visibly separate panels** with their own headings (for example "Area analysis" and "Places for rent or sale here"). Never put a listing inside a score card, and never suggest a high score means a place is available.

## Screens (MUST)
1. **Map** (CARTO Positron basemap): hex layer coloured by gap score, category toggle (Education / Healthcare), legend, "Data updated" stamp, data attribution.
2. **Analyze panel:** residents, nearest school / health facility, facility counts at 500 m, 1 km and 2 km, gap score with newly reached people.
3. **Top-5 panel:** ranked areas, each with newly reached people, status and a short explanation (LLM text or deterministic template). Label "potential service-gap indicator".
4. **Listings panel (separate):** active listings in the selected H3 cell or Sangkat. The panel says which one ("Listings in this hexagon" / "Listings in Sangkat X"). Filters: rent or sale, property type, budget, size. Cards: price, size, property type, transaction type, contact, last updated, **"Demo data" badge** when sample. Empty state: "No matching active listings in Domroy".
5. **Add listing form (no login):** drop a pin at the actual property location, transaction type, property type, price, size, contact. Basic validation. Owner can mark a listing inactive.
6. **Methodology and limitations page:** the caveats in PARENT section 1b, in plain language.

SHOULD: Business score for coffee shops and restaurants (type picker, score layer, reasons panel with competitor count), Simulate pin, report facility, Khmer/English toggle. After the hackathon: login, photos, moderation, verification badges.

**Wording rules for data:** label `land_price_band` as 2011 land tax value, not a market price. Never show or imply ratings, reviews, traffic or footfall. Call 1 km a proximity, not walking distance. Never show "verified". AI text is an explanation of the numbers, not their source. Business score is "relative suitability", never "chance of success".

## Design rules
- Plain language, no GIS jargon.
- Colour-blind-safe gap ramp, readable on a phone in sunlight.
- Mobile first, since judges and customers use phones.
- One primary action per screen.
- Show the numbers behind every score (explainability).

## Tech
MapLibre or Leaflet, pulls from the API in PARENT.md. Use a mock API until checkpoint B for endpoints not yet built. Real `data/clean/hexes.geojson` (804 hexes, about 0.4 MB) already exists, so the map can use real data from day one.

## Acceptance tests
- [ ] Loads in under 5 seconds on a phone hotspot
- [ ] Hex layer, legend and attribution visible
- [ ] Click gives metrics within 1 second
- [ ] Top-5 shows reasons for each zone
- [ ] Listings show a visible "Demo data" label when `is_demo`
- [ ] Listings sit in their own panel, separate from scores, and say which search area is used
- [ ] Empty listing search shows "No matching active listings"
- [ ] Methodology and limitations page reachable from the map
- [ ] Add-listing saves and appears after refresh
- [ ] No console errors in the smoke test (PARENT section 10)

## Design hand-off
Figma frames for each MUST screen by end of 21 Dec; small components first; then export spacing and colours as a short style list.

## Agent prompt template
> Build `<screen>` using the design `<link/description>`. Data comes from `<endpoint>` returning `<contract>`. Mobile first. Keep changes to the listed files. Add a short manual test checklist.

## Risks
Map performance with many hexes, tile source blocked (we saw 403 with OSM tiles, so use CARTO), and an overloaded UI. Mitigation: simplify, cap layers, test on a phone early.
