import { requireAccount } from "@/lib/account";
import { athleteEventOptions } from "@/lib/athletes";
import { AccountForm } from "./account-form";
import { ProfilePhotoUpload } from "./profile-photo-upload";
import {
  saveAthleteProfile,
  setAthleteProfilePublished,
} from "@/app/dashboard/profile-actions";
import styles from "@/app/dashboard/dashboard.module.css";
export async function AthleteProfileEditor() {
  const { client, user, profile } = await requireAccount();
  const { data: p, error } = await client
    .from("athlete_profiles")
    .select("*")
    .eq("athlete_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Your athlete profile could not be loaded.");
  return (
    <section className={`${styles.section} athlete-profile-editor`}>
      <header className="athlete-profile-heading">
        <div>
          <p className="app-eyebrow">ATHLETE PROFILE</p>
          <h2>Your public profile</h2>
          <p>Update what runners see before they book a call with you.</p>
        </div>
        <span className="athlete-profile-status">
          {p?.status === "approved" && p.is_published
            ? "PUBLIC PROFILE"
            : "NOT PUBLISHED"}
        </span>
      </header>
      <AccountForm action={saveAthleteProfile} submit="Save profile">
        <div className="athlete-profile-fields">
          <aside className="athlete-profile-photo-card">
            {p?.photo_path ? (
              <img
                src={`/athlete-photo/${user.id}?v=${encodeURIComponent(p.updated_at)}`}
                alt="Your profile photo"
              />
            ) : (
              <div
                className="athlete-profile-photo-placeholder"
                aria-hidden="true"
              >
                {profile.full_name?.trim().slice(0, 1).toUpperCase() || "R"}
              </div>
            )}
            <strong>PROFILE PHOTO</strong>
            <p>A clear photo helps runners recognise you.</p>
            <label className="athlete-profile-photo-upload">
              Choose photo
              <ProfilePhotoUpload currentPath={p?.photo_path || ""} />
            </label>
            <small>JPG, PNG or WebP</small>
          </aside>
          <div className="athlete-profile-details">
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
              <input
                name="headline"
                defaultValue={p?.headline}
                maxLength={160}
              />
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
              {athleteEventOptions.map((e) => (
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
            <p className="athlete-profile-photo-note">
              Only upload an image you have permission to publish.
            </p>
          </div>
        </div>
      </AccountForm>
      {p?.status === "approved" && (
        <AccountForm
          action={setAthleteProfilePublished}
          submit={p.is_published ? "Depublish profile" : "Publish profile"}
        >
          <input
            type="hidden"
            name="is_published"
            value={p.is_published ? "false" : "true"}
          />
          <p>
            {p.is_published
              ? "Your approved profile is visible to runners. Depublishing hides it and its sessions until you publish it again."
              : "Your approved profile is hidden from runners. Publish it when you are ready to be found and booked."}
          </p>
        </AccountForm>
      )}
      {p?.status === "approved" && p.is_published && (
        <a className="athlete-profile-view-link" href={`/athletes/${p.slug}`}>
          View public profile <span aria-hidden="true">↗</span>
        </a>
      )}
    </section>
  );
}
