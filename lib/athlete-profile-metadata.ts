import type { Metadata } from "next";
import { findAthlete } from "@/lib/athlete-data";
import { getTrainingOffers } from "@/lib/training-offers";

export async function athleteProfileMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const athlete = await findAthlete(slug);
  if (!athlete) return { title: "Athlete not found" };

  const isDemo = athlete.id.startsWith("homepage-demo-");
  const offers = isDemo ? [] : await getTrainingOffers(athlete.id);
  const canBook = !isDemo && athlete.consultations.length > 0;
  const hasPlan = offers.some((offer) => offer.weeks !== null);
  const hasCoaching = offers.some((offer) => offer.weeks === null);
  const training = hasPlan && hasCoaching
    ? "personalised training plans or monthly coaching"
    : hasPlan ? "a personalised training plan" : hasCoaching ? "monthly coaching" : null;
  const description = canBook && training
    ? `Book a 1:1 call or request ${training} from ${athlete.name} on REPPD.`
    : canBook ? `Book a 1:1 call with ${athlete.name} on REPPD.`
    : training ? `Request ${training} from ${athlete.name} on REPPD.`
    : `Explore ${athlete.name}’s athlete profile on REPPD.`;
  const title = `${athlete.name} · Athlete profile`;

  return {
    title,
    description,
    openGraph: {
      title: `${title} — REPPD`,
      description,
      url: `/${encodeURIComponent(athlete.slug)}`,
      siteName: "REPPD",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — REPPD`,
      description,
    },
  };
}
