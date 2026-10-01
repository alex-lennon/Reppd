"use client";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    DailyIframe?: {
      createFrame: (element: HTMLElement, options: Record<string, unknown>) => {
        join: (options: Record<string, unknown>) => Promise<void>;
        leave: () => Promise<void>;
      };
    };
  }
}

export function VideoRoom({ roomUrl, token }: { roomUrl: string; token: string }) {
  const container = useRef<HTMLDivElement>(null);
  const frameRef = useRef<ReturnType<NonNullable<Window["DailyIframe"]>["createFrame"]> | undefined>(undefined);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let frame: ReturnType<NonNullable<Window["DailyIframe"]>["createFrame"]> | undefined;
    const start = async () => {
      if (!container.current || !window.DailyIframe) return;
      setError("");
      setLoading(true);
      frame = window.DailyIframe.createFrame(container.current, { showLeaveButton: true, iframeStyle: { width: "100%", height: "min(70vh, 720px)", border: "0" } });
      frameRef.current = frame;
      try {
        await frame.join({ url: roomUrl, token });
        setLoading(false);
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
    return () => { void frame?.leave(); };
  }, [roomUrl, token, attempt]);
  return <div><div ref={container} style={{ width: "100%", minHeight: "min(70vh, 720px)", border: "1px solid currentColor" }} />{loading && <p role="status">Loading your private video call…</p>}{error && <p role="alert">{error} <button className="button light small" type="button" onClick={() => { void frameRef.current?.leave(); setAttempt((value) => value + 1); }}>Try again</button></p>}</div>;
}
