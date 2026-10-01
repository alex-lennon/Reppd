"use client";

import { useEffect, useState } from "react";
import { ukLabel, ukTime } from "@/lib/booking";

function formatLocal(value: string, timeOnly: boolean) {
  return new Intl.DateTimeFormat(
    undefined,
    timeOnly
      ? { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }
      : {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZoneName: "short",
        },
  ).format(new Date(value));
}

export function LocalDateTime({ value }: { value: string }) {
  const [label, setLabel] = useState(() => ukLabel(value));
  useEffect(() => setLabel(formatLocal(value, false)), [value]);
  return <time dateTime={value}>{label}</time>;
}

export function LocalTime({ value }: { value: string }) {
  const [label, setLabel] = useState(() => ukTime(value));
  useEffect(() => setLabel(formatLocal(value, true)), [value]);
  return <time dateTime={value}>{label}</time>;
}
