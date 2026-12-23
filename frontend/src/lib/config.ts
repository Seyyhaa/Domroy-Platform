/** Settings from frontend/.env.local. Next.js only replaces these names when they are written out in full. */
const apiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/$/, "")
const googleKey = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim()

export const config = {
  /** Address of the Domroy API. Empty means sample data in the browser only. */
  apiUrl,
  /** "mock" answers in the browser. "api" asks POST /api/chat and falls back to the browser. */
  chatMode: process.env.NEXT_PUBLIC_CHAT_MODE === "api" && apiUrl ? ("api" as const) : ("mock" as const),
  /** "mock" is Leaflet with free CARTO tiles and no key. "google" needs a key with billing enabled. */
  mapProvider: process.env.NEXT_PUBLIC_MAP_PROVIDER === "google" ? ("google" as const) : ("mock" as const),
  googleKey,
}
