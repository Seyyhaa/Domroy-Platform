import type { NextConfig } from "next"

/** Address of the API. The browser only ever talks to this website, which passes /api on. */
const api = process.env.API_ORIGIN ?? "http://localhost:3000"

/** The old assistant used invented data and is gone. Remove this once the new one is here. */
const notReady = ["assistant"]

const nextConfig: NextConfig = {
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
  redirects: async () => [
    ...notReady.map((page) => ({ source: `/${page}/:rest*`, destination: "/explore", permanent: false })),
    { source: "/forgot-password", destination: "/sign-in", permanent: false },
  ],
}

export default nextConfig
