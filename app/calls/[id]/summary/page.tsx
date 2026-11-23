import { notFound } from "next/navigation";
import { CallSummary } from "@/components/call-summary";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your REPPD call summary" };

export default async function CallSummaryPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ durationSeconds?: string; summaryIssue?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const parsed = Number(query.durationSeconds);
  const durationSeconds = Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 86400) : 0;
  return <CallSummary bookingId={id} durationSeconds={durationSeconds} summaryIssue={query.summaryIssue === "1"} />;
}
