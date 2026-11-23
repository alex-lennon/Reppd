import { requireAccount } from "@/lib/account";
import { AccountForm } from "./account-form";
import { ProfilePhotoUpload } from "./profile-photo-upload";
import {
  AthleteProfileGallery,
  AthleteProfileVideo,
} from "./athlete-profile-media-upload";
import {
  saveAthleteProfile,
  setAthleteProfilePublished,
} from "@/app/dashboard/profile-actions";
import styles from "@/app/dashboard/dashboard.module.css";
import { uniqueProfileSlug } from "@/lib/profile-slug";
import { listAthletes } from "@/lib/athlete-data";
export async function AthleteProfileEditor() {
  const { client, user, profile } = await requireAccount();
  const { data: p, error } = await client
    .from("athlete_profiles")
    .select("*")
    .eq("athlete_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Your athlete profile could not be loaded.");
  const roster =
    p?.status === "approved" ? await listAthletes().catch(() => []) : [];
  const publicSlug =
    roster.find((athlete) => athlete.id === user.id)?.slug ||
    uniqueProfileSlug(p?.display_name || profile.full_name || "", new Set());
  return (
    <section className={`${styles.section} athlete-profile-editor`}>
      <header className="athlete-profile-heading">
        <div>
          <p className="app-eyebrow">ATHLETE PROFILE</p>
          <h2>Your public profile</h2>
        </div>
        <span className="athlete-profile-status">
          {p?.status === "approved" && p.is_published
            ? "PUBLIC PROFILE"
            : "NOT PUBLISHED"}
        </span>
      </header>
      <AccountForm action={saveAthleteProfile} submit="Save profile">
        {p?.display_name &&
          p.status === "approved" &&
          p.is_published &&
          publicSlug.length > 0 && (
            <p className="athlete-profile-photo-note">
              Your profile link:{" "}
              <a href={`/${publicSlug}`}>reppd.xyz/{publicSlug}</a>. It updates
              when you save a new public name; a number is added if the name is
              already in use.
            </p>
          )}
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
            <label className="athlete-profile-photo-upload">
              Choose photo
              <ProfilePhotoUpload currentPath={p?.photo_path || ""} />
            </label>
            <small>JPG, PNG or WebP</small>
            <strong>PROFILE GALLERY</strong>
            <AthleteProfileGallery currentPaths={p?.gallery_paths || []} />
            <strong>PROFILE VIDEO</strong>
            <AthleteProfileVideo currentPath={p?.profile_video_path || ""} />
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
            <label>
              What can runners ask you about?
              <textarea
                name="ask_about"
                placeholder="Training, race tactics, balancing running with work…"
                defaultValue={p?.ask_about || ""}
                maxLength={1000}
                rows={3}
              />
            </label>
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
    </section>
  );
}
