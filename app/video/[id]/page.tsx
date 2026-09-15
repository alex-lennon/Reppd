import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/account";
import { createDailyToken } from "@/lib/daily";
import styles from "@/app/dashboard/dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your REPPD call" };

export default async function VideoCall({ params }: { params: Promise<{ id: string }> }) {
  const { client, user } = await requireAccount();
  const { id } = await params;
  const { data: booking } = await client
    .from("bookings")
    .select("id,title,starts_at,ends_at,status,video_room_name,video_room_url,athlete_id,runner_id")
    .eq("id", id)
    .maybeSingle();
  if (!booking || booking.status !== "confirmed" || !booking.video_room_name || !booking.video_room_url || ![booking.athlete_id, booking.runner_id].includes(user.id)) notFound();
  const token = await createDailyToken({
    roomName: booking.video_room_name,
    userName: user.email || "REPPD participant",
    isOwner: booking.athlete_id === user.id,
    startsAt: booking.starts_at,
    endsAt: booking.ends_at,
  });
  return (
    <div className={styles.page}>
      <p className="eyebrow">YOUR REPPD SESSION</p>
      <h1>{booking.title}</h1>
      <p>This call is transcribed temporarily to create AI summary notes. Audio and video are not recorded or retained.</p>
      <iframe
        title="REPPD video call"
        src={`${booking.video_room_url}?t=${encodeURIComponent(token)}`}
        allow="camera; microphone; fullscreen; display-capture"
        style={{ width: "100%", minHeight: "min(70vh, 720px)", border: "1px solid currentColor" }}
      />
    </div>
  );
}
