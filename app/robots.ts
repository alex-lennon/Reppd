import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.REPPD_SITE_URL || "https://www.reppd.xyz";
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
    sitemap: base + "/sitemap.xml",
  };
}
