import type { NextConfig } from "next"

/** Rules for the browser. The API sends its own, from helmet. */
const headers = Object.entries({
  /* No other website can show Domroy inside its own page and trick people into clicking. */
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  /* OpenStreetMap needs to see which website asks for its map, so this can't be "no-referrer". */
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}).map(([key, value]) => ({ key, value }))

/** Address of the API. The browser only ever talks to this website, which passes /api on. */
const api = process.env.API_ORIGIN ?? "http://localhost:3000"

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /* Only docker/web.Dockerfile asks for this: a small folder that runs without node_modules. */
  output: process.env.STANDALONE ? "standalone" : undefined,
  headers: async () => [{ source: "/((?!api/).*)", headers }],
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
}

export default nextConfig
