import { requireAccount } from "@/lib/account";
import { eventGroups } from "@/lib/athletes";
import { AccountForm } from "./account-form";
import {
  saveAthleteProfile,
  submitProfile,
  addDayOff,
  removeDayOff,
} from "@/app/dashboard/profile-actions";
export async function AthleteProfileEditor() {
  const { client, user, profile } = await requireAccount();
  const [{ data: p, error }, { data: days, error: daysError }] =
    await Promise.all([
      client
        .from("athlete_profiles")
        .select("*")
        .eq("athlete_id", user.id)
        .maybeSingle(),
      client
        .from("unavailable_dates")
        .select("id,day")
        .eq("athlete_id", user.id)
        .order("day"),
    ]);
  if (error || daysError)
    throw new Error("Your athlete profile could not be loaded.");
  return (
    <>
      <section>
        <h2>Your public profile</h2>
        <p>
          Status: <strong>{p?.status || "draft"}</strong>
        </p>
        <p>
          New profiles and changes stay hidden until REPPD approves them. Saving
          changes returns your profile to draft.
        </p>
        {p?.photo_path && (
          <img
            src={`/athlete-photo/${user.id}?v=${encodeURIComponent(p.updated_at)}`}
            alt="Your profile photo"
            style={{ width: 140, height: 170, objectFit: "cover" }}
          />
        )}
        <AccountForm action={saveAthleteProfile} submit="Save profile draft">
          <label>
            Public name
            <input
              name="display_name"
              defaultValue={p?.display_name || profile.full_name}
              required
              maxLength={100}
            />
          </label>
          <label>
            Location
            <input
              name="location"
              placeholder="Leeds, UK"
              defaultValue={p?.location}
              maxLength={100}
            />
          </label>
          <label>
            Short introduction
            <input name="headline" defaultValue={p?.headline} maxLength={160} />
          </label>
          <label>
            Bio
            <textarea
              name="bio"
              defaultValue={p?.bio || profile.bio}
              maxLength={2000}
              rows={6}
            />
          </label>
          <fieldset>
            <legend>Your events</legend>
            {eventGroups.slice(1).map((e) => (
              <label className="check-label" key={e}>
                <input
                  type="checkbox"
                  name="events"
                  value={e}
                  defaultChecked={p?.events?.includes(e)}
                />
                {e}
              </label>
            ))}
          </fieldset>
          <label>
            Achievements — one per line, up to 10
            <textarea
              name="achievements"
              defaultValue={p?.achievements?.join("\n")}
              maxLength={2000}
              rows={5}
            />
          </label>
          <label>
            Profile photo — JPG, PNG or WebP, up to 2 MB
            <input
              type="file"
              name="photo"
              accept="image/jpeg,image/png,image/webp"
            />
          </label>
          <p>Use a photo you have permission to publish.</p>
        </AccountForm>
        {p?.status === "draft" && (
          <AccountForm action={submitProfile} submit="Submit for approval" />
        )}
        {p?.status === "approved" && (
          <a className="text-link" href={`/athletes/${p.slug}`}>
            View public profile ↗
          </a>
        )}
      </section>
      <section>
        <h2>Dates off</h2>
        <p>
          Block whole days when you cannot take calls. All dates use UK time.
          Weekly availability applies on other days.
        </p>
        {days?.map((d) => (
          <div key={d.id}>
            <p>{d.day}</p>
            <AccountForm action={removeDayOff} submit="Unblock date">
              <input type="hidden" name="id" value={d.id} />
            </AccountForm>
          </div>
        ))}
        <AccountForm action={addDayOff} submit="Block date">
          <label>
            Date
            <input type="date" name="day" required />
          </label>
        </AccountForm>
      </section>
    </>
  );
}
