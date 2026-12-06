import { AthleteDirectory } from "@/components/athlete-directory";
import { listAthletes } from "@/lib/athlete-data";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const query = (await searchParams).q?.trim() ?? "";
  const athletes = await listAthletes();

  return (
    <div className="page-wrap app-discovery-page">
      <h1 className="sr-only">Find an athlete</h1>
      <AthleteDirectory key={query} athletes={athletes} initialQuery={query} />
    </div>
  );
}
