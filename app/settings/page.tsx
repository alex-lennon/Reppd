import Link from "next/link";
import { redirect } from "next/navigation";
import { deleteAccount, signOut } from "@/app/auth/actions";
import { saveProfile } from "@/app/dashboard/actions";
import { changeAccountEmail, saveRunnerSettings } from "./actions";
import { AccountForm } from "@/components/account-form";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { requireAccount } from "@/lib/account";
import { accountsEnabled } from "@/lib/supabase/server";
import { saveAthleteBookingSmsSettings } from "@/app/account/actions";
import { bookingSmsConfigured } from "@/lib/booking-sms";
import styles from "./settings.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  if (!accountsEnabled()) redirect("/login");
  const { client, user, profile } = await requireAccount();

  const { data: owner } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: smsSettings } = profile.role === "athlete"
    ? await client
        .from("members")
        .select("booking_sms_phone,booking_sms_enabled")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };
  const showRunnerProfile = profile.role === "runner" && !owner;
  const runnerProfileResult = showRunnerProfile
    ? await client
        .from("runner_profiles")
        .select("age,running_stats,learning_goals,interests,photo_path")
        .eq("runner_id", user.id)
        .maybeSingle()
    : null;
  const runnerProfile = runnerProfileResult?.data ?? null;
  const runnerProfileError = runnerProfileResult?.error ?? null;
  const { data: signedPhoto } = runnerProfile?.photo_path
    ? await client.storage
        .from("athlete-photos")
        .createSignedUrl(runnerProfile.photo_path, 3600)
    : { data: null };

  if (owner)
    return (
      <section className="app-page">
        <div className="app-page-heading">
          <Link href="/account" className="app-back">
            ‹ ACCOUNT
          </Link>
          <p className="app-eyebrow">OWNER SETTINGS</p>
          <h1>Your workspace.</h1>
          <p>Manage REPPD and your sign-in details.</p>
        </div>
        <nav className="app-settings-list" aria-label="Owner settings">
          <Link className="app-settings-row" href="/account">
            <span>
              <strong>Owner dashboard</strong>
              <small>
                Review athletes, manage invitations, and see payouts.
              </small>
            </span>
            <span aria-hidden="true">↗</span>
          </Link>
        </nav>
        <section className="app-panel app-settings-panel" id="account-security">
          <div>
            <p className="app-eyebrow">ACCOUNT SECURITY</p>
            <h2>Your sign-in.</h2>
            <p>Update the email address on your REPPD account.</p>
          </div>
          <AccountForm action={changeAccountEmail} submit="Change email">
            <label>
              Email address
              <input
                name="email"
                type="email"
                defaultValue={user.email ?? ""}
                required
                maxLength={254}
                autoComplete="email"
              />
            </label>
          </AccountForm>
          <div className="app-actions">
            <Link
              className="app-button app-button-secondary"
              href="/forgot-password"
            >
              Reset password ↗
            </Link>
            <form action={signOut}>
              <button className="app-button app-button-secondary" type="submit">
                Log out
              </button>
            </form>
          </div>
          <DeleteAccountForm action={deleteAccount} />
        </section>
      </section>
    );

  return (
    <section className="app-page">
      <div className="app-page-heading">
        <Link href="/account" className="app-back">
          ‹ ACCOUNT
        </Link>
        <p className="app-eyebrow">
          {profile.role === "athlete" ? "ATHLETE SETUP" : "SETTINGS"}
        </p>
        <h1>{profile.role === "athlete" ? "Your setup." : "Your details."}</h1>
        <p>
          {profile.role === "athlete"
            ? "Choose what you want to manage."
            : "Manage your profile and sign-in details."}
        </p>
      </div>

      {profile.role === "athlete" && (
        <nav className="app-settings-list" aria-label="Athlete setup">
          {[
            [
              "Profile",
              "Edit your photo, biography and athlete details.",
              "/dashboard/athlete/profile",
            ],
            [
              "Sessions",
              "Set your call options and prices.",
              "/dashboard/athlete/sessions",
            ],
            [
              "Availability",
              "Choose the weekly times runners can book.",
              "/dashboard/athlete/availability",
            ],
            [
              "Days off",
              "Block dates when you are unavailable.",
              "/dashboard/athlete/days-off",
            ],
            [
              "Payouts",
              "Manage Stripe payouts and earnings.",
              "/dashboard/athlete/payouts",
            ],
            [
              "Bookings",
              "Review your recent sessions.",
              "/dashboard/athlete/bookings",
            ],
            [
              "Training plans",
              "Set plan length, start dates, weekly sessions and coaching prices.",
              "/dashboard/athlete/plans/setup",
            ],
          ].map(([title, detail, href]) => (
            <Link className="app-settings-row" key={title} href={href}>
              <span>
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
      )}

      {profile.role === "athlete" && (
        <section className="app-panel athlete-booking-sms" id="booking-text-alerts">
          <div>
            <h2>Get a text when a booking is confirmed.</h2>
          </div>
          {!bookingSmsConfigured() && (
            <p role="status">
              Text alerts are not active yet. You can save your choice now; alerts will start after REPPD’s SMS service is deployed.
            </p>
          )}
          <AccountForm action={saveAthleteBookingSmsSettings} submit="Save text alert preference">
            <label>
              UK mobile number
              <input
                name="booking_sms_phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="+447700900123"
                defaultValue={smsSettings?.booking_sms_phone || ""}
                maxLength={40}
              />
            </label>
            <label className="athlete-booking-sms-toggle">
              <span>Opt out</span>
              <input
                type="checkbox"
                role="switch"
                aria-label="Booking text alerts"
                name="booking_sms_enabled"
                defaultChecked={smsSettings?.booking_sms_enabled === true}
              />
              <span>Opt in</span>
            </label>
            <small>
              We’ll use your number only for booking alerts. REPPD texts can’t receive replies. To stop them, switch off booking text alerts here at any time. Standard message rates may apply.
            </small>
          </AccountForm>
        </section>
      )}

      {showRunnerProfile && runnerProfileError && (
        <p className="app-panel" role="status">
          Your name and sign-in details are available below. Running profile
          settings are not connected yet.
        </p>
      )}

      {profile.role !== "athlete" && (
        <section className="app-panel app-settings-panel">
          <div>
            <p className="app-eyebrow">PERSONAL DETAILS</p>
            <h2>
              {showRunnerProfile ? "Your running profile." : "Your account."}
            </h2>
            <p>
              {showRunnerProfile
                ? "These details and your photo are shared with an athlete before your confirmed session."
                : "Manage your account details and REPPD workspace."}
            </p>
            {profile.role === "athlete" && (
              <Link className={styles.workspaceLink} href="/dashboard/athlete">
                Athlete workspace ↗
              </Link>
            )}
            {owner && (
              <Link className={styles.workspaceLink} href="/dashboard">
                Owner dashboard ↗
              </Link>
            )}
            {!showRunnerProfile && <p>{user.email}</p>}
          </div>
          {showRunnerProfile ? (
            <AccountForm action={saveRunnerSettings} submit="Save profile">
              <label className={styles.photoField}>
                <span className={styles.avatar}>
                  {signedPhoto?.signedUrl ? (
                    <img src={signedPhoto.signedUrl} alt="Your profile" />
                  ) : (
                    <span aria-hidden="true">
                      {profile.full_name?.trim().slice(0, 1).toUpperCase() ||
                        "?"}
                    </span>
                  )}
                </span>
                <span>
                  Profile photo
                  <input
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                  />
                  <small>JPG, PNG or WebP · up to 8 MB</small>
                </span>
              </label>
              <label>
                Name
                <input
                  name="full_name"
                  defaultValue={profile.full_name}
                  required
                  maxLength={100}
                  autoComplete="name"
                />
              </label>
              <label>
                Age
                <input
                  name="age"
                  type="number"
                  min={1}
                  max={120}
                  defaultValue={runnerProfile?.age ?? ""}
                />
              </label>
              <label>
                What do you run?
                <textarea
                  name="running_stats"
                  rows={3}
                  maxLength={1000}
                  defaultValue={runnerProfile?.running_stats ?? ""}
                />
              </label>
              <label>
                What would you like to learn?
                <textarea
                  name="learning_goals"
                  rows={3}
                  maxLength={1000}
                  defaultValue={runnerProfile?.learning_goals ?? ""}
                />
              </label>
              <label>
                What are you interested in?
                <textarea
                  name="interests"
                  rows={3}
                  maxLength={1000}
                  defaultValue={runnerProfile?.interests ?? ""}
                />
              </label>
            </AccountForm>
          ) : (
            <AccountForm action={saveProfile} submit="Save name">
              <label>
                Name
                <input
                  name="full_name"
                  defaultValue={profile.full_name}
                  required
                  maxLength={100}
                  autoComplete="name"
                />
              </label>
            </AccountForm>
          )}
        </section>
      )}

      <section className="app-panel app-settings-panel" id="account-security">
        <div>
          <p className="app-eyebrow">ACCOUNT SECURITY</p>
          <h2>Your sign-in.</h2>
          <p>Update the email address on your REPPD account.</p>
        </div>
        <AccountForm action={changeAccountEmail} submit="Change email">
          <label>
            Email address
            <input
              name="email"
              type="email"
              defaultValue={user.email ?? ""}
              required
              maxLength={254}
              autoComplete="email"
            />
          </label>
        </AccountForm>
        <div className="app-actions">
          <Link
            className="app-button app-button-secondary"
            href="/forgot-password"
          >
            Reset password ↗
          </Link>
          <form action={signOut}>
            <button className="app-button app-button-secondary" type="submit">
              Log out
            </button>
          </form>
        </div>
        <DeleteAccountForm action={deleteAccount} />
      </section>
    </section>
  );
}
