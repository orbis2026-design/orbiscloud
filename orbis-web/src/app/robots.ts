import type { MetadataRoute } from "next";

function baseUrl() {
  return process.env.NEXTAUTH_URL || "http://localhost:3000";
}

export default function robots(): MetadataRoute.Robots {
  const base = baseUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/store", "/search", "/pages/"],
      disallow: ["/admin", "/studio", "/api/"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
