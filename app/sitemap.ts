import type { MetadataRoute } from "next";
import { listAthletes } from "@/lib/athlete-data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.REPPD_SITE_URL || "https://www.reppd.xyz";
  let athletes: Awaited<ReturnType<typeof listAthletes>> = [];
  try {
    athletes = await listAthletes();
  } catch {
    // Keep the public sitemap available while the database is unavailable.
  }
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: base + "/athletes", changeFrequency: "weekly", priority: 0.9 },
    { url: base + "/privacy", changeFrequency: "yearly", priority: 0.2 },
    { url: base + "/terms", changeFrequency: "yearly", priority: 0.2 },
    { url: base + "/safety", changeFrequency: "yearly", priority: 0.2 },
    ...athletes.map((athlete) => ({
      url: base + "/athletes/" + athlete.slug,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
