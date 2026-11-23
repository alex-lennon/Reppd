import { adminClient } from "@/lib/supabase/admin";
import { createDailyRoom, dailyRoomUrl } from "@/lib/daily";
import { sendBookingConfirmationEmails } from "@/lib/booking-email";
import { sendAthleteBookingSms } from "@/lib/booking-sms";

type BookingVideo = {
  id: string;
  runner_id?: string;
  athlete_id?: string;
  title?: string;
  starts_at?: string;
  ends_at: string;
  price_pence?: number;
  athlete_name?: string;
  runner_name?: string;
  video_room_name?: string | null;
  video_room_url?: string | null;
  confirmation_email_sent_at?: string | null;
};

export async function ensureBookingVideoRoom(booking: BookingVideo) {
  if (booking.video_room_name && booking.video_room_url)
    return {
      video_room_name: booking.video_room_name,
      video_room_url: booking.video_room_url,
    };
  if (!process.env.DAILY_API_KEY || !process.env.DAILY_DOMAIN) return null;

  const room = await createDailyRoom(booking.id, booking.ends_at);
  const videoRoomUrl = room.url || dailyRoomUrl(room.name);
  const db = adminClient();
  const { data, error } = await db
    .from("bookings")
    .update({ video_room_name: room.name, video_room_url: videoRoomUrl })
    .eq("id", booking.id)
    .is("video_room_url", null)
    .select("video_room_name,video_room_url")
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  const { data: current, error: currentError } = await db
    .from("bookings")
    .select("video_room_name,video_room_url")
    .eq("id", booking.id)
    .single();
  if (currentError) throw currentError;
  return current;
}

export async function ensureBookingConfirmationEmail(
  booking: BookingVideo,
  videoRoomUrl: string | null,
) {
  if (booking.id && booking.athlete_id && booking.runner_name && booking.title && booking.starts_at) {
    try {
      await sendAthleteBookingSms(booking);
    } catch {
      // A text delivery issue must not interrupt payment confirmation or email.
    }
  }
  if (
    !videoRoomUrl ||
    booking.confirmation_email_sent_at ||
    !booking.runner_id ||
    !booking.athlete_id ||
    !booking.title ||
    !booking.starts_at ||
    booking.price_pence === undefined ||
    !booking.athlete_name ||
    !booking.runner_name
  )
    return false;
  const db = adminClient();
  const [{ data: buyer }, { data: athlete }] = await Promise.all([
    db.auth.admin.getUserById(booking.runner_id),
    db.auth.admin.getUserById(booking.athlete_id),
  ]);
  if (!buyer.user?.email || !athlete.user?.email) return false;
  const sent = await sendBookingConfirmationEmails(
    {
      id: booking.id,
      title: booking.title,
      starts_at: booking.starts_at,
      ends_at: booking.ends_at,
      price_pence: booking.price_pence,
      athlete_name: booking.athlete_name,
      runner_name: booking.runner_name,
      video_room_url: videoRoomUrl,
    },
    buyer.user.email,
    athlete.user.email,
  );
  if (!sent) return false;
  await db
    .from("bookings")
    .update({ confirmation_email_sent_at: new Date().toISOString() })
    .eq("id", booking.id)
    .is("confirmation_email_sent_at", null);
  return true;
}
