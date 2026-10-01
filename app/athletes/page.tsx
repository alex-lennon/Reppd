import type { Metadata } from "next";
import { AthleteDirectory } from "@/components/athlete-directory";
import { listAthletes } from "@/lib/athlete-data";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Find your athlete" };
export default async function Athletes({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; event?: string }>;
}) {
  const params = await searchParams;
  const athletes = await listAthletes();
  return (
    <div className="page-wrap">
      <div className="eyebrow">THE PEOPLE BEHIND THE PERFORMANCES</div>
      <div className="directory-heading">
        <h1>
          Find your <em>athlete.</em>
        </h1>
        <p>
          Different distances. Shared ambition.
          <br />
          Find the experience that speaks to your next goal.
        </p>
      </div>
      <p className="demo-note">
        Every athlete on REPPD has been accepted onto the platform.
      </p>
      <AthleteDirectory
        athletes={athletes}
        initialQuery={params.q || ""}
        initialEvent={params.event || "All events"}
      />
    </div>
  );
}
