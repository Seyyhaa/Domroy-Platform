import type { NextConfig } from "next"

/** Address of the API. The browser only ever talks to this website, which passes /api on. */
const api = process.env.API_ORIGIN ?? "http://localhost:3000"

/** Screens that ran on invented data and were removed. Old links to them open the map. Remove a name before you use it again. */
const removed = ["overview", "analysis", "competitors", "assistant", "reports", "projects"]

const nextConfig: NextConfig = {
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
  redirects: async () => [
    ...removed.map((page) => ({ source: `/${page}/:rest*`, destination: "/explore", permanent: false })),
    { source: "/forgot-password", destination: "/sign-in", permanent: false },
  ],
}

export default nextConfig
