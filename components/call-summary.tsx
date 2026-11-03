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

export function CallSummary({ bookingId, durationSeconds }: { bookingId: string; durationSeconds: number }) {
  const router = useRouter();
  const [data, setData] = useState<SummaryData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let attempts = 0;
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
  const notesPending = data?.bothConsented && !ready && data?.summaryStatus !== "failed";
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
      <p className="call-summary-duration"><strong>TIME TOGETHER</strong><span>{elapsed(durationSeconds)}</span></p>
      <div className="call-summary-notes">
        <h3>MAIN TAKEAWAYS</h3>
        {ready ? <p className="call-summary-copy">{data.summary}</p>
          : !data && !error ? <p role="status">Loading your meeting notes…</p>
          : data?.summaryStatus === "failed" ? <p role="status">We couldn’t create the AI notes for this call. Your session details are still available in Bookings.</p>
          : notesPending ? <p role="status">Your AI notes are being prepared. They’ll appear here once everyone has left the call.</p>
          : error ? <p role="status">{error}</p>
          : <p>AI notes weren’t enabled for this call. Both people need to agree before a transcript can be made.</p>}
      </div>
      {data?.isRunner && (ready || notesPending) && <p className="call-summary-email">A copy of your AI notes will also be sent to your REPPD account email once they’re ready.</p>}
      <div className="call-summary-actions">
        {data?.isRunner && <a className="app-button" href={data.athleteSlug ? `/athletes/${encodeURIComponent(data.athleteSlug)}` : "/athletes"}>BOOK {data.athleteName.toUpperCase()} AGAIN</a>}
        <a className="app-button app-button-secondary" href="/bookings">View bookings</a>
      </div>
      <p className="call-summary-thanks">Thanks for choosing REPPD. Keep building your running journey.</p>
    </div>
  </section>;
}
