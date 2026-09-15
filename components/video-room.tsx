"use client";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    DailyIframe?: {
      createFrame: (element: HTMLElement, options: Record<string, unknown>) => {
        join: (options: Record<string, unknown>) => Promise<void>;
        leave: () => Promise<void>;
        on: (event: string, handler: (event: { text?: string }) => void) => void;
      };
    };
  }
}

export function VideoRoom({ bookingId, roomUrl, token }: { bookingId: string; roomUrl: string; token: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let frame: ReturnType<NonNullable<Window["DailyIframe"]>["createFrame"]> | undefined;
    let transcript = "";
    let stopped = false;
    const finish = () => {
      if (stopped) return;
      stopped = true;
      void fetch("/api/video/finalize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId }) });
    };
    const start = async () => {
      if (!container.current || !window.DailyIframe) return;
      frame = window.DailyIframe.createFrame(container.current, { showLeaveButton: true, iframeStyle: { width: "100%", height: "min(70vh, 720px)", border: "0" } });
      frame.on("transcription-message", (event) => {
        if (!event.text) return;
        transcript += `${event.text} `;
        void fetch("/api/video/transcript", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId, text: event.text }) });
      });
      frame.on("left-meeting", finish);
      await frame.join({ url: roomUrl, token });
    };
    const existing = document.querySelector("script[data-daily-client]");
    if (existing) void start();
    else {
      const script = document.createElement("script");
      script.src = `https://unpkg.com/@daily-co/daily-js@${process.env.NEXT_PUBLIC_DAILY_CLIENT_VERSION || "0.79.0"}`;
      script.dataset.dailyClient = "true";
      script.onload = () => void start();
      script.onerror = () => setError("The video call could not be loaded.");
      document.head.appendChild(script);
    }
    return () => { void frame?.leave(); finish(); };
  }, [bookingId, roomUrl, token]);
  return <div><div ref={container} style={{ width: "100%", minHeight: "min(70vh, 720px)", border: "1px solid currentColor" }} />{error && <p role="alert">{error}</p>}</div>;
}
