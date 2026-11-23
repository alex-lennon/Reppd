"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

declare global {
  interface Window {
    DailyIframe?: {
      createFrame: (element: HTMLElement, options: Record<string, unknown>) => {
        join: (options: Record<string, unknown>) => Promise<void>;
        leave: () => Promise<void>;
        startTranscription?: () => Promise<unknown>;
        stopTranscription?: () => Promise<unknown>;
        participants: () => Record<string, { local?: boolean }>;
        on: (event: string, handler: (event?: unknown) => void) => unknown;
      };
    };
  }
}

export function VideoRoom({ roomUrl, token, bookingId, hasConsented, bothConsented }: { roomUrl: string; token: string; bookingId: string; hasConsented: boolean; bothConsented: boolean }) {
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);
  const frameRef = useRef<ReturnType<NonNullable<Window["DailyIframe"]>["createFrame"]> | undefined>(undefined);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [consentChoice, setConsentChoice] = useState<boolean | null>(hasConsented ? true : null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState("");
  const [finishingSummary, setFinishingSummary] = useState(false);
  async function chooseConsent(consent: boolean) {
    setConsentBusy(true); setConsentError("");
    try {
      const response = await fetch("/api/video/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId, consent }) });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "Your choice could not be saved.");
      if (consent) {
        // The server-rendered Daily token predates this choice and cannot start transcription.
        window.location.reload();
      } else {
        setConsentChoice(false);
      }
    } catch (error) { setConsentError(error instanceof Error ? error.message : "Your choice could not be saved."); }
    finally { setConsentBusy(false); }
  }
  useEffect(() => {
    let frame: ReturnType<NonNullable<Window["DailyIframe"]>["createFrame"]> | undefined;
    let disposed = false;
    let consentPollTimer: ReturnType<typeof setTimeout> | undefined;
    const start = async () => {
      if (!container.current || !window.DailyIframe) return;
      setError("");
      setLoading(true);
      if (consentChoice === null) return;
      frame = window.DailyIframe.createFrame(container.current, { showLeaveButton: true, iframeStyle: { width: "100%", height: "min(70vh, 720px)", border: "0" } });
      frameRef.current = frame;
      const transcript: string[] = [];
      const speakerLabels = new Map<string, string>();
      let summaryRequest: Promise<boolean> | null = null;
      let joinedAt: number | null = null;
      let leaving = false;
      let participantsConsented = bothConsented;
      let transcriptionStartRequested = false;
      const startTranscriptionIfReady = () => {
        if (!participantsConsented || transcriptionStartRequested || !frame?.startTranscription) return;
        transcriptionStartRequested = true;
        void Promise.resolve().then(() => frame?.startTranscription?.()).catch(() => {
          // Another participant may have started transcription at the same time.
          transcriptionStartRequested = false;
        });
      };
      const submitSummary = () => {
        if (summaryRequest) return summaryRequest;
        const transcriptText = transcript.join("\n").trim();
        summaryRequest = Promise.resolve().then(() => fetch("/api/video/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(transcriptText.length < 20
            ? { bookingId, transcriptUnavailable: true }
            : { bookingId, transcript: transcriptText }),
        })).then((response) => response.ok || response.status === 422).catch(() => false);
        return summaryRequest;
      };
      frame.on("joined-meeting", () => { joinedAt ??= Date.now(); startTranscriptionIfReady(); });
      frame.on("transcription-message", (event) => {
        if (!event || typeof event !== "object") return;
        const item = event as { text?: unknown; participantId?: unknown };
        if (typeof item.text === "string" && item.text.trim()) {
          const participantId = typeof item.participantId === "string" ? item.participantId : "unknown";
          if (!speakerLabels.has(participantId)) speakerLabels.set(participantId, `Speaker ${speakerLabels.size + 1}`);
          transcript.push(`${speakerLabels.get(participantId)}: ${item.text.trim()}`);
        }
      });
      frame.on("left-meeting", () => {
        if (leaving || disposed) return;
        leaving = true;
        const durationSeconds = joinedAt ? Math.max(0, Math.floor((Date.now() - joinedAt) / 1000)) : 0;
        const remaining = frame?.participants?.() ?? {};
        const isLastParticipant = !Object.values(remaining).some((participant) => !participant.local);
        void (async () => {
          let summaryIssue = false;
          try {
            if (participantsConsented && isLastParticipant) {
              setFinishingSummary(true);
              const stopTranscription = Promise.resolve()
                .then(() => frame?.stopTranscription?.())
                .then(() => undefined)
                .catch(() => undefined);
              await Promise.race([
                stopTranscription,
                new Promise<void>((resolve) => setTimeout(resolve, 5000)),
              ]);
              // Daily may emit the final transcript snippet just after stopTranscription resolves.
              await new Promise<void>((resolve) => setTimeout(resolve, 500));
              const submitted = await Promise.race([
                submitSummary(),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000)),
              ]);
              summaryIssue = submitted !== true;
            }
          } catch {
            summaryIssue = participantsConsented && isLastParticipant;
          } finally {
            if (!disposed) {
              const summaryUrl = `/calls/${encodeURIComponent(bookingId)}/summary?durationSeconds=${durationSeconds}${summaryIssue ? "&summaryIssue=1" : ""}`;
              try { router.replace(summaryUrl); }
              catch { window.location.assign(summaryUrl); }
            }
          }
        })();
      });
      try {
        await frame.join({ url: roomUrl, token });
        joinedAt ??= Date.now();
        setLoading(false);
        const checkConsent = async () => {
          if (participantsConsented || disposed) return;
          try {
            const response = await fetch(`/api/video/consent?bookingId=${encodeURIComponent(bookingId)}`, { cache: "no-store" });
            const result = await response.json().catch(() => null);
            participantsConsented = response.ok && result?.bothConsented === true;
            startTranscriptionIfReady();
          } catch {
            // Retry while the call stays open; consent changes must reach the live call.
          }
          if (!participantsConsented && consentChoice !== false && !disposed) consentPollTimer = setTimeout(() => { void checkConsent(); }, 5000);
        };
        if (!participantsConsented && consentChoice !== false) consentPollTimer = setTimeout(() => { void checkConsent(); }, 1000);
      } catch {
        setLoading(false);
        setError("The video call could not be joined. Check your connection and try again.");
      }
    };
    const existing = document.querySelector("script[data-daily-client]");
    if (existing) void start();
    else {
      const script = document.createElement("script");
      script.src = `https://unpkg.com/@daily-co/daily-js@${process.env.NEXT_PUBLIC_DAILY_CLIENT_VERSION || "0.79.0"}`;
      script.dataset.dailyClient = "true";
      script.onload = () => void start();
      script.onerror = () => { setLoading(false); setError("The video call could not be loaded."); };
      document.head.appendChild(script);
    }
    return () => { disposed = true; clearTimeout(consentPollTimer); void frame?.leave(); };
  }, [roomUrl, token, attempt, consentChoice, bookingId, router, bothConsented]);
  if (consentChoice === null) return <section><h2>Optional AI meeting notes</h2><p>If both people agree, REPPD will transcribe the call and create key takeaways afterward. The transcript is sent for summarization and is not kept by REPPD. Transcription starts only after both people opt in.</p><p>{consentError && <span role="alert">{consentError} </span>}<button className="button dark" type="button" disabled={consentBusy} onClick={() => void chooseConsent(true)}>{consentBusy ? "Saving…" : "Agree and join with AI notes"}</button> <button className="button light" type="button" disabled={consentBusy} onClick={() => void chooseConsent(false)}>Join without AI notes</button></p></section>;
  return <div><div ref={container} style={{ width: "100%", minHeight: "min(70vh, 720px)", border: "1px solid currentColor" }} />{loading && <p role="status">Loading your private video call…</p>}{finishingSummary && <p role="status">Saving your AI notes…</p>}{error && <p role="alert">{error} <button className="button light small" type="button" onClick={() => { void frameRef.current?.leave(); setAttempt((value) => value + 1); }}>Try again</button></p>}</div>;
}
