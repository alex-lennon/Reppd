import { notFound } from "next/navigation";
import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { createDailyToken } from "@/lib/daily";
import { dailyJoinAvailableAt } from "@/lib/daily-time";
import { ukLabel } from "@/lib/booking";
import { VideoRoom } from "@/components/video-room";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your REPPD call" };

export default async function VideoCall({ params }: { params: Promise<{ id: string }> }) {
  const { client, user } = await requireAccount();
  const { id } = await params;
  const { data: booking } = await client
    .from("bookings")
    .select("id,title,starts_at,ends_at,status,payment_status,price_pence,video_room_name,video_room_url,athlete_id,runner_id,athlete_transcription_consent,runner_transcription_consent")
    .eq("id", id)
    .maybeSingle();
  if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id)) notFound();
  const back = <Link className="app-button app-button-secondary" href="/bookings">Back to bookings</Link>;
  if (booking.status !== "confirmed") return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>Call unavailable.</h1><p>This booking is no longer confirmed, so its video call can’t be joined.</p>{back}</div></section>;
  if (booking.payment_status !== "paid" && !(booking.payment_status === "not_required" && booking.price_pence === 0)) return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>Payment required.</h1><p>Complete payment for this booking before joining its video call.</p>{back}</div></section>;
  const availableAt = dailyJoinAvailableAt(booking.starts_at);
  if (Date.parse(availableAt) > Date.now()) return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>Your call will be available soon.</h1><p>Your private video call becomes available 15 minutes before the session, at {ukLabel(availableAt)}. Please come back then.</p>{back}</div></section>;
  if (Date.parse(booking.ends_at) + 60 * 60 * 1000 <= Date.now()) return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>This call has ended.</h1><p>The scheduled call time has passed, so this room is no longer available.</p>{back}</div></section>;
  if (!booking.video_room_name || !booking.video_room_url) return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>Call link unavailable.</h1><p>This booking doesn’t have an active video room. Contact REPPD support if you think this is a mistake.</p>{back}</div></section>;
  let token: string;
  try {
    token = await createDailyToken({
      roomName: booking.video_room_name,
      userName: user.email || "REPPD participant",
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      transcriptionEnabled: booking.athlete_transcription_consent === true && booking.runner_transcription_consent === true,
    });
  } catch {
    return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>We can’t open this call right now.</h1><p>Check that the call is within its scheduled time. If it is, contact REPPD support.</p>{back}</div></section>;
  }
  return (
    <section className="app-page app-video-call-page">
      <div className="app-page-heading"><p className="app-eyebrow">YOUR REPPD SESSION</p><h1>{booking.title}</h1><p>Calls are not audio or video recorded. Optional transcription and AI takeaways start only when both participants agree before the call. If a participant does not join, leave the call and contact <a href="mailto:alexlennon1500@gmail.com">REPPD support</a>.</p></div>
      <div className="app-panel"><VideoRoom roomUrl={booking.video_room_url} token={token} bookingId={booking.id} hasConsented={booking.athlete_id === user.id ? booking.athlete_transcription_consent : booking.runner_transcription_consent} bothConsented={booking.athlete_transcription_consent === true && booking.runner_transcription_consent === true} /></div>
    </section>
  );
}
