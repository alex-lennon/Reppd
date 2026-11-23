import { adminClient } from "@/lib/supabase/admin";
import { recordAuditEvent } from "@/lib/audit";

/** Remove owned data and anonymise booking references before deleting Auth. */
export async function deleteReppdAccount(userId: string) {
  const db = adminClient();
  const anonymisedBooking = {
    runner_name: "Deleted account",
    notes: "",
    summary_transcript: null,
    summary_notes: null,
    summary_status: "not_started",
    summary_generated_at: null,
    video_room_name: null,
    video_room_url: null,
  };
  const { error: runnerBookingError } = await db.from("bookings")
    .update({ ...anonymisedBooking, runner_id: null }).eq("runner_id", userId);
  const { error: athleteBookingError } = await db.from("bookings")
    .update({ ...anonymisedBooking, athlete_name: "Deleted account", athlete_id: null }).eq("athlete_id", userId);
  if (runnerBookingError || athleteBookingError) throw new Error("Your booking history could not be anonymised. Please try again.");

  // Auth deletion is blocked while a user owns storage objects. Uploaded
  // videos are nested under user/booking, so walk that folder tree first.
  const { data: buckets, error: bucketListError } = await db.storage.listBuckets();
  if (bucketListError) throw new Error("Account uploads could not be checked for deletion.");
  for (const bucketName of ["athlete-photos", "athlete-profile-videos", "runner-clips", "athlete-intros"]) {
    // Some optional upload buckets may not exist in older deployments yet.
    if (!buckets.some((bucket) => bucket.id === bucketName)) continue;
    const bucket = db.storage.from(bucketName);
    const paths: string[] = [];
    const collect = async (folder: string, depth = 0): Promise<void> => {
      if (depth > 4) throw new Error("Account upload folder is nested too deeply.");
      let offset = 0;
      while (true) {
        const { data, error } = await bucket.list(folder, { limit: 1000, offset });
        if (error) throw new Error("Account uploads could not be listed for deletion.");
        const objects = data ?? [];
        for (const item of objects) {
          const path = `${folder}/${item.name}`;
          if (!item.id && !item.metadata) await collect(path, depth + 1);
          else paths.push(path);
        }
        if (objects.length < 1000) break;
        offset += objects.length;
      }
    };
    await collect(userId);
    for (let offset = 0; offset < paths.length; offset += 100) {
      const { error } = await bucket.remove(paths.slice(offset, offset + 100));
      if (error) throw new Error("Account uploads could not be removed. Please contact support.");
    }
  }

  const { error: athleteProfileError } = await db.from("athlete_profiles").delete().eq("athlete_id", userId);
  const { error: adminError } = await db.from("site_admins").delete().eq("user_id", userId);
  const { error: daysOffError } = await db.from("unavailable_dates").delete().eq("athlete_id", userId);
  if (athleteProfileError || adminError || daysOffError) throw new Error("Your account data could not be removed. Please contact support.");

  try { await recordAuditEvent({ eventType: "account_deleted", actorId: userId }); } catch { /* Audit logging must not prevent deletion. */ }
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error("Your account could not be deleted. Please contact support.");
}
