import type { Metadata } from "next";
import { findAthlete } from "@/lib/athlete-data";
import { AthleteProfilePage } from "@/components/athlete-profile-page";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const athlete = await findAthlete(slug);
  return {
    title: athlete ? `${athlete.name} · Athlete profile` : "Athlete not found",
    description: athlete?.headline,
  };
}

export default async function Profile({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AthleteProfilePage slug={slug} />;
}
