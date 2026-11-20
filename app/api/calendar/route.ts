function escapeIcs(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const title = url.searchParams.get("title")?.slice(0, 200);
  const start = toIcsDate(url.searchParams.get("start") || "");
  const end = toIcsDate(url.searchParams.get("end") || "");
  const description = url.searchParams.get("description")?.slice(0, 2000) || "";
  const location = url.searchParams.get("location")?.slice(0, 1000) || "";
  if (!title || !start || !end || end <= start) {
    return new Response("Invalid calendar event details.", { status: 400 });
  }

  const calendar = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//REPPD//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@reppd.xyz`,
    `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `LOCATION:${escapeIcs(location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  return new Response(calendar, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="reppd-booking.ics"',
      "Cache-Control": "no-store",
    },
  });
}
