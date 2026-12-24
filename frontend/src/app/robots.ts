import type { MetadataRoute } from "next"

/** Polite programs, such as Google, follow this. The limits in the API and nginx stop the others. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/data/", "/my-properties", "/projects", "/reports", "/settings"] } }
}
