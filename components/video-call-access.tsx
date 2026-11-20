"use client";

import { useEffect, useState } from "react";

export function VideoCallAccess({
  startsAt,
  availableAt,
  roomReady,
  bookingId,
}: {
  startsAt: string;
  availableAt: string;
  roomReady: boolean;
  bookingId: string;
}) {
  const [available, setAvailable] = useState(Date.now() >= Date.parse(availableAt));

  useEffect(() => {
    if (available) return;
    const timer = window.setInterval(() => {
      if (Date.now() >= Date.parse(availableAt)) {
        setAvailable(true);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [available, availableAt]);

  if (!available) {
    const time = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(availableAt));
    return <p className="video-call-availability" role="status">Your private video call link will be available from {time}.</p>;
  }

  if (!roomReady) {
    return <p className="video-call-availability" role="status">Your private video call link is being prepared.</p>;
  }

  if (Date.parse(startsAt) + 60 * 60 * 1000 <= Date.now()) {
    return <p className="app-call-ended" role="status">This call has ended and can no longer be joined.</p>;
  }

  return <a href={`/video/${bookingId}`}>Join private video call ↗</a>;
}
