import { accountClient, accountsEnabled } from "@/lib/supabase/server";
const stamp = (d: string) =>
  new Date(d)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const escape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!accountsEnabled()) return new Response(null, { status: 404 });
  const client = await accountClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return new Response("Please log in.", { status: 401 });
  const { id } = await params;
  const { data: b } = await client
    .from("bookings")
    .select("id,title,starts_at,ends_at,status,video_room_url")
    .eq("id", id)
    .maybeSingle();
  if (!b || b.status !== "confirmed")
    return new Response(null, { status: 404 });
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//REPPD//Reservations//EN",
    "BEGIN:VEVENT",
    `UID:${b.id}@reppd`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(b.starts_at)}`,
    `DTEND:${stamp(b.ends_at)}`,
    `SUMMARY:${escape("REPPD: " + b.title)}`,
    `DESCRIPTION:${escape(b.video_room_url ? `REPPD reservation. Join your private call: ${b.video_room_url}` : "REPPD reservation. Check your REPPD account for the private video link.")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="reppd-reservation.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
