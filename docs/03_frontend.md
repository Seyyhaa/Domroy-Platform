# 03_frontend.md: Map UI and user flow (child of PARENT.md)

**Owners:** Sophat Panhaseth (design) + Eang Lang (implementation) · **Delivers by:** screens at A, real data at B, full flow at C

## Goal
A clear, fast, mobile-friendly map app that makes the demo story obvious to a non-technical judge.

## Demo story the UI must support
Search an underserved Khan (for example Praek Pnov or Chbar Ampov; final choice after the formula decision) → see gap map → click a spot for metrics → open Top-5 → open the top zone → see listings with labels → contact or add a listing.

Second audience (proposed, SHOULD): small business owner picks a type such as Cafe → sees opportunity hexes → each shows its reasons (people nearby, anchors, road proxy, competitors within 1 km).

## Screens (MUST)
1. **Map** (CARTO Positron basemap): hex layer coloured by gap score, vertical toggle (Clinic / School), legend, "Data updated" stamp, data attribution.
2. **Analyze panel:** residents, nearest clinic/school, facility counts at 1/2/3 km, gap score.
3. **Top-5 panel:** ranked zones, each with a short "why" (factor bars: demand, distance, access, affordability).
4. **Listings panel:** cards in the selected zone: price, size, usage, contact, "Demo data" badge when sample.
5. **Add listing form:** location pin, type, price, size, contact. Basic validation.

SHOULD: **Business finder** (type picker, opportunity layer, reasons panel; proposed), Simulate pin, report facility, Khmer/English toggle. COULD: login, photos.

**Wording rules for data:** label `land_price_band` as an estimate. Never show or imply ratings, reviews or foot traffic; call road score a "road traffic proxy". AI text, if shown, is an explanation of the numbers, not the source of them.

## Design rules
- Plain language, no GIS jargon.
- Colour-blind-safe gap ramp, readable on a phone in sunlight.
- Mobile first, since judges and customers use phones.
- One primary action per screen.
- Show the factor values behind every score (explainability).

## Tech
MapLibre or Leaflet, pulls from the API in PARENT.md. Use a mock API until checkpoint B for endpoints not yet built. Real `data/clean/hexes.geojson` (804 hexes, about 0.4 MB) already exists, so the map can use real data from day one.

## Acceptance tests
- [ ] Loads in under 5 seconds on a phone hotspot
- [ ] Hex layer, legend and attribution visible
- [ ] Click gives metrics within 1 second
- [ ] Top-5 shows reasons for each zone
- [ ] Listings show a visible "Demo data" label when `is_demo`
- [ ] Add-listing saves and appears after refresh
- [ ] No console errors in the smoke test (PARENT section 10)

## Design hand-off
Figma frames for each MUST screen by end of 21 Dec; small components first; then export spacing and colours as a short style list.

## Agent prompt template
> Build `<screen>` using the design `<link/description>`. Data comes from `<endpoint>` returning `<contract>`. Mobile first. Keep changes to the listed files. Add a short manual test checklist.

## Risks
Map performance with many hexes, tile source blocked (we saw 403 with OSM tiles, so use CARTO), and an overloaded UI. Mitigation: simplify, cap layers, test on a phone early.
