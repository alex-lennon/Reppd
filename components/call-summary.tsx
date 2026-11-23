"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type SummaryData = {
  id: string; title: string; startsAt: string; endsAt: string; athleteId: string;
  athleteSlug: string | null; athleteName: string; runnerName: string; isRunner: boolean;
  bothConsented: boolean; summary: string | null; summaryStatus: "not_started" | "processing" | "ready" | "failed";
};

function elapsed(seconds: number) {
  const safe = Math.max(0, Math.min(Math.floor(seconds), 24 * 60 * 60));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  return minutes ? `${minutes} min${minutes === 1 ? "" : "s"}${remainder ? ` ${remainder} sec` : ""}` : `${remainder} sec`;
}

function readableSpeakerLabels(summary: string) {
  const labels = new Map<string, string>();
  return summary.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, (id) => {
    if (!labels.has(id)) labels.set(id, `Speaker ${labels.size + 1}`);
    return labels.get(id) || "Speaker";
  });
}

export function CallSummary({ bookingId, durationSeconds, summaryIssue }: { bookingId: string; durationSeconds: number; summaryIssue: boolean }) {
  const router = useRouter();
  const [data, setData] = useState<SummaryData | null>(null);
  const [error, setError] = useState("");
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    let active = true;
    let attempts = 0;
    let notStartedCount = 0;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const response = await fetch(`/api/video/summary/${encodeURIComponent(bookingId)}`, { cache: "no-store" });
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.error || "Your call summary could not be loaded.");
        if (!active) return;
        setData(result as SummaryData);
        setError("");
        attempts += 1;
        if (result.summaryStatus === "not_started" && result.bothConsented) {
          notStartedCount += 1;
          if (notStartedCount >= 12) setStalled(true);
        } else {
          notStartedCount = 0;
          setStalled(false);
        }
        if (attempts < 120 && (result.summaryStatus === "processing" || (result.summaryStatus === "not_started" && result.bothConsented))) timer = setTimeout(load, 5000);
      } catch (cause) {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Your call summary could not be loaded.");
        timer = setTimeout(load, 10000);
      }
    };
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [bookingId]);

  const ready = data?.summaryStatus === "ready" && data.summary;
  const visibleSummary = data?.summary ? readableSpeakerLabels(data.summary) : "";
  const notesPending = data?.bothConsented && !ready && data?.summaryStatus !== "failed";
  const handoffFailed = !ready && data?.summaryStatus === "not_started" && (summaryIssue || stalled);
  return <section className="app-page app-call-summary-page">
    <button type="button" className="call-summary-close" aria-label="Close summary and go to home" onClick={() => router.replace("/")}>×</button>
    <div className="app-page-heading call-summary-heading">
      <p className="app-eyebrow">YOUR REPPD SESSION</p>
      <h1>THANK YOU FOR BOOKING</h1>
      <p>{data ? `Your conversation with ${data.athleteName} is complete.` : "Your conversation is complete."}</p>
    </div>
    <div className="app-panel call-summary-panel">
      <p className="app-eyebrow">MEETING STATS</p>
      <h2>{data?.title || "Your REPPD call"}</h2>
      {durationSeconds > 0 && <p className="call-summary-duration"><strong>TIME TOGETHER</strong><span>{elapsed(durationSeconds)}</span></p>}
      <div className="call-summary-notes">
        <h3>MAIN TAKEAWAYS</h3>
        {ready ? <p className="call-summary-copy">{visibleSummary}</p>
          : !data && !error ? <p role="status">Loading your meeting notes…</p>
          : data?.summaryStatus === "failed" ? <p role="status">We couldn’t create the AI notes for this call. Your session details are still available in Bookings.</p>
          : handoffFailed ? <p role="alert">We couldn’t receive the call transcript, so AI notes weren’t started and no summary email was sent. Please contact REPPD support.</p>
          : notesPending ? <p role="status">Once they’re ready, your AI notes will be emailed to both you and {data.isRunner ? data.athleteName : "the runner who booked this session"} using the email addresses on your REPPD accounts.</p>
          : error ? <p role="status">{error}</p>
          : <p>AI notes weren’t enabled for this call. Both people need to agree before a transcript can be made.</p>}
      </div>
      <div className="call-summary-actions">
        {data?.isRunner && <a className="app-button" href={data.athleteSlug ? `/athletes/${encodeURIComponent(data.athleteSlug)}` : "/athletes"}>BOOK {data.athleteName.toUpperCase()} AGAIN</a>}
        <a className="app-button app-button-secondary" href="/bookings">View bookings</a>
      </div>
      <p className="call-summary-thanks">Thank you for choosing REPPD.</p>
    </div>
  </section>;
}
