import type { NextConfig } from "next"

/** Address of the API. The browser only ever talks to this website, which passes /api on. */
const api = process.env.API_ORIGIN ?? "http://localhost:3000"

const nextConfig: NextConfig = {
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
}

export default nextConfig
