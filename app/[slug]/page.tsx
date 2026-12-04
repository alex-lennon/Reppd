import { athleteProfileMetadata } from "@/lib/athlete-profile-metadata";
import { AthleteProfilePage } from "@/components/athlete-profile-page";

export const dynamic = "force-dynamic";

export const generateMetadata = athleteProfileMetadata;

export default async function Profile({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AthleteProfilePage slug={slug} />;
}
