"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { finishAthleteSignup, requestPasswordReset, updatePassword } from "@/app/auth/actions";

export function PasswordForm({
  mode,
  enabled,
  resetFailed = false,
  inviteFailed = false,
  next = "/",
}: {
  mode: "request" | "update" | "invite";
  enabled: boolean;
  resetFailed?: boolean;
  inviteFailed?: boolean;
  next?: string;
}) {
  const updating = mode === "update";
  const inviting = mode === "invite";
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(
    inviting ? finishAthleteSignup : updating ? updatePassword : requestPasswordReset,
    {},
  );

  return (
    <div className={`auth-page${inviting ? "" : " password-page"}`}>
      {inviting && (
        <aside className="auth-brand">
          <h2>REPPD.</h2>
          <div className="auth-brand-visual" aria-hidden="true">
            <span>REPPD / 001</span>
            <strong>
              BOOK
              <br />
              BETTER
              <br />
              ADVICE.
            </strong>
            <small>ATHLETE-LED / ONE-TO-ONE</small>
          </div>
        </aside>
      )}
      <section className={`auth-content${inviting ? "" : " password-content"}`}>
        <Link href={inviting ? "/login" : `/login?${new URLSearchParams({ next })}`} className="auth-back">
          ← Back to login
        </Link>
        <div className={`auth-form-wrap${inviting ? "" : " password-form-wrap"}`}>
          <h1>
            {inviting ? "Finish your athlete signup." : updating ? "Choose a new password." : "Reset your password."}
          </h1>
          {inviting && (
            <p>Set a password to complete your REPPD account. If your athlete access is already approved, we’ll take you to your profile setup next.</p>
          )}
          {resetFailed && (
            <p role="alert" className="form-notice">
              We couldn’t verify that reset link. Request a new one below, then
              open the latest link in this same browser.
            </p>
          )}
          {inviteFailed && (
            <p role="alert" className="form-notice">We couldn’t verify this invitation. Ask REPPD to send you a new invite, then open the latest email.</p>
          )}
          {!enabled && !inviting && (
            <p className="form-notice">Accounts aren’t open yet.</p>
          )}
          <form action={action}>
            {mode === "request" && <input type="hidden" name="next" value={next} />}
            {updating || inviting ? (
              <label>
                {inviting ? "Create a password" : "New password"}
                <span className="password-field">
                  <input
                    name="password"
                    aria-label={inviting ? "Create a password" : "New password"}
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                    disabled={!enabled || pending}
                  />
                  <button
                    type="button"
                    aria-pressed={show}
                    onClick={() => setShow(!show)}
                  >
                    {show ? "Hide" : "Show"}
                  </button>
                </span>
                <small>At least 12 characters.</small>
              </label>
            ) : (
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  disabled={!enabled || pending}
                />
              </label>
            )}
            <button
              className="button dark auth-submit"
              disabled={!enabled || pending}
            >
              {pending
                ? "Please wait…"
                : inviting
                  ? "Continue signup"
                  : updating
                    ? "Update password"
                  : "Send reset link"}
            </button>
            {state.error && (
              <p role="alert" className="form-notice">
                {state.error}
              </p>
            )}
            {state.message && (
              <p role="status" className="form-success">
                {state.message}
              </p>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
