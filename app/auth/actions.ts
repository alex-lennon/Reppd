"use server";
import { redirect } from "next/navigation";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { field } from "@/lib/account-validation";
import { cookies } from "next/headers";
import { safeReturn } from "@/lib/booking";
import { adminClient } from "@/lib/supabase/admin";
import { requireAccount } from "@/lib/account";
import { recordAuditEvent } from "@/lib/audit";

export type FormResult = { error?: string; message?: string };
export async function authenticate(
  mode: "login" | "signup",
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  if (!accountsEnabled())
    return { error: "Accounts aren’t open yet. Please check back soon." };
  if (mode === "signup" && process.env.REPPD_PUBLIC_SIGNUP_ENABLED !== "true")
    return { error: "Registration opens soon. Existing members can log in." };
  let signedIn = false;
  const next = safeReturn(form.get("next"));
  try {
    if (mode === "signup" && form.get("age_confirmed") !== "yes")
      return { error: "You must confirm that you are at least 13 to create an account." };
    const email = field(form, "email", 254);
    const password = form.get("password");
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length > 128 ||
      password.length < (mode === "signup" ? 12 : 1)
    )
      return {
        error:
          "Enter a valid email and password. New passwords need at least 12 characters.",
      };
    const client = await accountClient();
    if (mode === "signup") {
      const name = field(form, "name", 100);
      if (!name) return { error: "Enter your name." };
      const origin = process.env.REPPD_SITE_URL;
      if (!origin) return { error: "Signup is temporarily unavailable." };
      (await cookies()).set("reppd_return", next, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 3600,
      });
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          emailRedirectTo: `${origin}/auth/callback`,
        },
      });
      if (error)
        return {
          error:
            "We couldn’t create your account. Check your details or try again later.",
        };
      signedIn = !!data.session;
      if (!signedIn)
        return {
          message:
            "Check your email to confirm your account. If you already have an account, log in.",
        };
    } else {
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error)
        return {
          error:
            "Unable to log in. Check your details and make sure your email is confirmed.",
        };
      signedIn = true;
    }
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
  if (signedIn) redirect(next);
  return {};
}
export async function signOut() {
  const client = await accountClient();
  const { error } = await client.auth.signOut();
  if (error) throw new Error("Could not log out. Please try again.");
  redirect("/login");
}

export async function deleteAccount(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  if (form.get("confirm") !== "delete")
    return { error: "Confirm account deletion to continue." };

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
  const { error: runnerBookingError } = await db
    .from("bookings")
    .update({ ...anonymisedBooking, runner_id: null })
    .eq("runner_id", user.id);
  const { error: athleteBookingError } = await db
    .from("bookings")
    .update({ ...anonymisedBooking, athlete_name: "Deleted account", athlete_id: null })
    .eq("athlete_id", user.id);
  if (runnerBookingError || athleteBookingError)
    return { error: "Your booking history could not be anonymised. Please try again." };

  const { data: athlete } = await db
    .from("athlete_profiles")
    .select("photo_path")
    .eq("athlete_id", user.id)
    .maybeSingle();
  if (athlete?.photo_path) {
    await db.storage.from("athlete-photos").remove([athlete.photo_path]);
  }
  await db.from("athlete_profiles").delete().eq("athlete_id", user.id);
  await db.from("site_admins").delete().eq("user_id", user.id);
  await db.from("unavailable_dates").delete().eq("athlete_id", user.id);
  await recordAuditEvent({ eventType: "account_deleted", actorId: user.id });
  await client.auth.signOut();
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error)
    return { error: "Your account could not be deleted. Please contact support." };
  redirect("/?account=deleted");
}

export async function requestPasswordReset(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  if (!accountsEnabled())
    return { error: "Accounts aren’t open yet. Please check back soon." };
  try {
    const email = field(form, "email", 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return { error: "Enter a valid email address." };
    const origin = process.env.REPPD_SITE_URL;
    if (!origin)
      return { error: "Password recovery is temporarily unavailable." };
    const client = await accountClient();
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=/update-password`,
    });
    if (error)
      return {
        error:
          "We couldn’t send a reset link. Please wait a few minutes and try again.",
      };
    return {
      message:
        "If an account exists for that email, we’ve sent a password reset link. Open the latest email link in this same browser.",
    };
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
}

export async function updatePassword(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  if (!accountsEnabled())
    return { error: "Accounts aren’t open yet. Please check back soon." };
  try {
    const password = form.get("password");
    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128
    )
      return { error: "Use a password between 12 and 128 characters." };
    const client = await accountClient();
    const { data } = await client.auth.getClaims();
    if (!data?.claims)
      return { error: "This reset link has expired. Request a new one." };
    const { error } = await client.auth.updateUser({ password });
    if (error)
      return {
        error: "Your password couldn’t be updated. Request a new link.",
      };
    await client.auth.signOut();
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
  redirect("/login?password=updated");
}
