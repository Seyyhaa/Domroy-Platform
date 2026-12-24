import type { NextConfig } from "next"

/** Address of the API. The browser only ever talks to this website, which passes /api on. */
const api = process.env.API_ORIGIN ?? "http://localhost:3000"

/**
 * What a page may load and run: a second lock, for the day that someone finds a way to put HTML into a page.
 * The browser then refuses scripts in attributes (onerror, onclick), scripts from other websites and sending data
 * to other websites. 'unsafe-inline' stays for <script> tags, because Next.js writes them into its ready-made
 * pages, so this is not a full lock. Reasons: docs/12_security.md
 */
const dev = process.env.NODE_ENV === "development"
const tiles = "https://tile.openstreetmap.org https://*.basemaps.cartocdn.com https://tiles.openfreemap.org"
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${tiles}`,
  "font-src 'self'",
  `connect-src 'self' ${tiles}${dev ? " ws:" : ""}`,
  /* The street map draws in a worker that it makes itself. */
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")
const pageHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  /* OpenStreetMap asks for the address of the website, so this can't be "no-referrer". */
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /* Answers from /api bring their own, stricter headers. */
  headers: async () => [{ source: "/((?!api/).*)", headers: pageHeaders }],
  /* Only docker/web.Dockerfile asks for this: a small folder that runs without node_modules. */
  output: process.env.STANDALONE ? "standalone" : undefined,
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
}

export default nextConfig
