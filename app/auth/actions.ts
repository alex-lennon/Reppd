"use server";
import { redirect } from "next/navigation";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { field } from "@/lib/account-validation";
import { cookies } from "next/headers";
import { passwordRecoveryReturnCookie } from "@/lib/password-recovery-return";
import { safeReturn } from "@/lib/booking";
import { requireAccount } from "@/lib/account";
import { athleteInviteTokenForReturnPath, findActiveAthleteInvite } from "@/lib/athlete-invite-links";
import { deleteReppdAccount } from "@/lib/account-deletion";

export type FormResult = { error?: string; message?: string; bookingId?: string };
export async function authenticate(
  mode: "login" | "signup",
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  if (!accountsEnabled())
    return { error: "Accounts aren’t open yet. Please check back soon." };
  let signedIn = false;
  const next = safeReturn(form.get("next"));
  try {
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
    if (mode === "signup") {
      const token = athleteInviteTokenForReturnPath(next);
      const invite = token ? await findActiveAthleteInvite(token) : null;
      if (token && !invite)
        return { error: "This athlete invitation was already used or has expired." };
      if (invite?.invited_email && invite.invited_email !== email.trim().toLowerCase())
        return { error: "Use the email address the invitation was made for." };
      if (!invite && process.env.REPPD_PUBLIC_SIGNUP_ENABLED !== "true")
        return { error: "Registration opens soon. Existing members can log in." };
    }
    const client = await accountClient();
    if (mode === "signup") {
      const origin = process.env.REPPD_SITE_URL;
      if (!origin) return { error: "Signup is temporarily unavailable." };
      (await cookies()).set("reppd_return", next, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 86400,
      });
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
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
            "Check your email to confirm your account. After confirming, you’ll add your name and date of birth to finish setting up.",
        };
    } else {
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        const message =
          error.code === "email_not_confirmed"
            ? "Please confirm your email using the link we sent before logging in."
            : error.message.toLowerCase().includes("invalid login credentials")
              ? "Email or password is incorrect. Check both and try again, or reset your password."
              : "We couldn’t log you in. Check your details and try again.";
        return { error: message };
      }
      signedIn = true;
    }
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
  if (signedIn) {
    if (mode === "signup") redirect(`/complete-profile?next=${encodeURIComponent(next)}`);
    const client = await accountClient();
    const { data: { user } } = await client.auth.getUser();
    if (user) {
      const { data: member } = await client.from("members").select("full_name,date_of_birth").eq("id", user.id).maybeSingle();
      if (!member?.full_name?.trim() || !member.date_of_birth)
        redirect(`/complete-profile?next=${encodeURIComponent(next)}`);
    }
    redirect(next);
  }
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

  try {
    await deleteReppdAccount(user.id);
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Your account could not be deleted. Please contact support." };
  }
  await client.auth.signOut();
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
    // Password recovery already requires the same browser for the PKCE flow.
    // A separate cookie preserves the return without changing the production callback allowlist.
    (await cookies()).set(passwordRecoveryReturnCookie, safeReturn(form.get("next")), {
      httpOnly: true, sameSite: "lax", path: "/", secure: new URL(origin).protocol === "https:", maxAge: 3600,
    });
    return {
      message:
        "If an account exists for that email, we’ve sent a password reset link. Open the latest email link in this same browser.",
    };
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
}

export async function continuePasswordRecovery(form: FormData): Promise<never> {
  const fail = (): never => redirect("/forgot-password?reset=failed");
  const tokenHash = form.get("token_hash");
  const redirectValue = form.get("redirect_to");
  const siteValue = process.env.REPPD_SITE_URL;
  if (
    typeof tokenHash !== "string" ||
    !/^[A-Za-z0-9_-]{20,512}$/.test(tokenHash) ||
    typeof redirectValue !== "string" ||
    redirectValue.length > 2048 ||
    !siteValue
  )
    return fail();

  let parsedReturnUrl: URL | null = null;
  try {
    parsedReturnUrl = new URL(redirectValue);
  } catch {}
  if (!parsedReturnUrl) return fail();
  const returnUrl = parsedReturnUrl;

  const siteUrl = new URL(siteValue);

  const websiteReturn =
    returnUrl.origin === siteUrl.origin &&
    returnUrl.pathname === "/auth/callback" &&
    returnUrl.searchParams.get("next") === "/update-password";
  const mobileReturn =
    returnUrl.protocol === "reppd:" &&
    returnUrl.hostname === "auth" &&
    returnUrl.pathname === "/callback" &&
    returnUrl.searchParams.get("next") === "update-password";
  if (!websiteReturn && !mobileReturn) return fail();

  if (mobileReturn) {
    returnUrl.searchParams.set("token_hash", tokenHash);
    returnUrl.searchParams.set("type", "recovery");
    redirect(returnUrl.toString());
  }

  if (!accountsEnabled()) return fail();
  const client = await accountClient();
  const { error } = await client.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });
  if (error) return fail();
  redirect("/update-password");
}

export async function finishAthleteSignup(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  const password = form.get("password");
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  )
    return { error: "Use a password between 12 and 128 characters." };
  let destination = "/athlete-signup/complete";
  try {
    const client = await accountClient();
    const { data } = await client.auth.getClaims();
    if (!data?.claims)
      return { error: "This invitation has expired. Ask us to send a new one." };
    const { error } = await client.auth.updateUser({ password });
    if (error)
      return { error: "Your account couldn’t be completed. Please try again." };
    const { profile } = await requireAccount();
    if (profile.role === "athlete") destination = "/dashboard/athlete/profile";
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
  redirect(destination);
}

export async function updatePassword(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  if (!accountsEnabled())
    return { error: "Accounts aren’t open yet. Please check back soon." };
  const store = await cookies();
  const next = safeReturn(store.get(passwordRecoveryReturnCookie)?.value);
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
    store.delete(passwordRecoveryReturnCookie);
  } catch {
    return { error: "We couldn’t connect. Please try again." };
  }
  redirect(`/login?${new URLSearchParams({ password: "updated", next })}`);
}
