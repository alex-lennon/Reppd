import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import type { Athlete } from "./athletes";
import { previewAthletes } from "./preview-athletes";
import { uniqueProfileSlug } from "./profile-slug";

// Public reads deliberately use no user session.
export function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }),
    },
  });
}
export const listAthletes = cache(async (): Promise<Athlete[]> => {
  const localPreview =
    process.env.NODE_ENV === "development" ? previewAthletes : [];
  const client = publicClient();
  if (!client) return withPublicProfileSlugs(localPreview);
  const { data, error } = await client
    .from("athlete_profiles")
    .select(
      "athlete_id,slug,display_name,bio,location,headline,events,achievements,photo_path,gallery_paths,profile_video_path,ask_about",
    )
    .eq("status", "approved")
    .order("display_name")
    .order("athlete_id");
  if (error && localPreview.length) return withPublicProfileSlugs(localPreview);
  if (error)
    throw new Error(
      "The athlete directory is temporarily unavailable. Please try again.",
    );
  if (!data.length) return withPublicProfileSlugs(localPreview);
  const { data: sessions, error: sessionError } = await client
    .from("session_types")
    .select("id,athlete_id,title,description,minutes,price_pence")
    .in(
      "athlete_id",
      data.map((p) => p.athlete_id),
    )
    .order("minutes");
  if (sessionError) throw new Error("Session details could not be loaded.");
  const approvedAthletes: Athlete[] = data.map((p) => ({
    id: p.athlete_id,
    slug: p.slug,
    name: p.display_name,
    bio: p.bio,
    location: p.location,
    headline: p.headline,
    events: p.events,
    achievements: p.achievements,
    sport: "running",
    image: `/athlete-photo/${p.athlete_id}`,
    gallery: p.gallery_paths || [],
    profileVideo: p.profile_video_path
      ? `/athlete-profile-media/${p.athlete_id}/video?path=${encodeURIComponent(p.profile_video_path)}`
      : null,
    askAbout: p.ask_about || "",
    imagePosition: "center",
    intro: "In their words.",
    bests: [],
    specialties: p.events,
    consultations: (sessions || [])
      .filter((s) => s.athlete_id === p.athlete_id)
      .map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description,
        minutes: s.minutes,
        pricePence: s.price_pence,
        topics: [],
      })),
  }));
  return withPublicProfileSlugs([...approvedAthletes, ...localPreview]);
});

function withPublicProfileSlugs(athletes: Athlete[]) {
  const taken = new Set<string>();
  return athletes.map((athlete) => {
    const slug = uniqueProfileSlug(athlete.name, taken) || athlete.slug;
    taken.add(slug);
    return { ...athlete, slug, legacySlug: athlete.slug };
  });
}
export async function findAthlete(slug: string) {
  const athletes = await listAthletes();
  return (
    athletes.find((a) => a.slug === slug) ||
    athletes.find((a) => a.legacySlug === slug)
  );
}
