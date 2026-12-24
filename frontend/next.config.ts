import type { NextConfig } from "next"

/** Address of the API. The browser only ever talks to this website, which passes /api on. */
const api = process.env.API_ORIGIN ?? "http://localhost:3000"

/** These screens still run on invented sample data. Remove a line once its screen uses the API. */
const notReady = ["overview", "analysis", "competitors", "compare", "assistant", "reports", "projects"]

const nextConfig: NextConfig = {
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
  redirects: async () => [
    ...notReady.map((page) => ({ source: `/${page}/:rest*`, destination: "/explore", permanent: false })),
    { source: "/forgot-password", destination: "/sign-in", permanent: false },
  ],
}

export default nextConfig
