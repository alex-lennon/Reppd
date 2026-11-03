import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { createDailyToken, dailyRoomUrl } from "@/lib/daily";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "Session not found." }, 404);

  try {
    const user = await mobileUser(request);
    if (!user) return json({ error: "Sign in again to join your call." }, 401);

    const { data: booking, error } = await adminClient()
      .from("bookings")
      .select("id,title,starts_at,ends_at,status,payment_status,video_room_name,video_room_url,athlete_id,runner_id,athlete_name,runner_name,athlete_transcription_consent,runner_transcription_consent")
      .eq("id", id)
      .or(`athlete_id.eq.${user.id},runner_id.eq.${user.id}`)
      .maybeSingle();
    if (error) return json({ error: "Your session could not be loaded. Please try again." }, 503);
    if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id))
      return json({ error: "This session is unavailable for your account." }, 404);
    if (booking.status !== "confirmed" || booking.payment_status !== "paid")
      return json({ error: "The call opens after your booking is confirmed and paid." }, 409);

    const startsAt = Date.parse(booking.starts_at);
    const endsAt = Date.parse(booking.ends_at);
    if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt)
      return json({ error: "Your session time is unavailable. Please contact REPPD." }, 503);
    // Match the existing Daily token and room expiry window.
    const now = Date.now();
    if (now < startsAt - 15 * 60 * 1000)
      return json({ error: "Your call opens 15 minutes before the session starts." }, 409);
    if (now >= endsAt + 60 * 60 * 1000)
      return json({ error: "This session’s call window has ended." }, 410);

    if (!booking.video_room_name || !booking.video_room_url || !/^[a-z0-9_-]+$/i.test(booking.video_room_name))
      return json({ error: "Your private call room is not ready yet. Please try again later." }, 503);
    const room = new URL(booking.video_room_url);
    const expectedRoom = new URL(dailyRoomUrl(booking.video_room_name));
    if (room.protocol !== "https:" || !/^[a-z0-9-]+\.daily\.co$/i.test(room.hostname)
      || room.username || room.password || room.port || room.search || room.hash
      || room.origin !== expectedRoom.origin || room.pathname !== expectedRoom.pathname)
      return json({ error: "Your private call room is not configured correctly." }, 503);

    const token = await createDailyToken({
      roomName: booking.video_room_name,
      userName: booking.athlete_id === user.id ? booking.athlete_name || "REPPD athlete" : booking.runner_name || "REPPD participant",
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      transcriptionEnabled: booking.athlete_transcription_consent === true && booking.runner_transcription_consent === true,
    });
    if (typeof token !== "string" || !token.trim()) throw new Error("Missing meeting token.");
    return json({ roomUrl: room.href, roomOrigin: expectedRoom.origin, token, title: booking.title || "REPPD session" });
  } catch {
    return json({ error: "The test video service is not ready. Please try again later." }, 503);
  }
}
