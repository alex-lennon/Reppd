"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { requestPasswordReset, updatePassword } from "@/app/auth/actions";

export function PasswordForm({
  mode,
  enabled,
  resetFailed = false,
}: {
  mode: "request" | "update";
  enabled: boolean;
  resetFailed?: boolean;
}) {
  const updating = mode === "update";
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState(
    updating ? updatePassword : requestPasswordReset,
    {},
  );

  return (
    <div className="auth-page">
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
      <section className="auth-content">
        <Link href="/login" className="auth-back">
          ← Back to login
        </Link>
        <div className="auth-form-wrap">
          <h1>
            {updating ? "Choose a new password." : "Reset your password."}
          </h1>
          {resetFailed && (
            <p role="alert" className="form-notice">
              We couldn’t verify that reset link. Request a new one below, then
              open the latest link in this same browser.
            </p>
          )}
          {!enabled && <p className="form-notice">Accounts aren’t open yet.</p>}
          <form action={action}>
            {updating ? (
              <label>
                New password
                <span className="password-field">
                  <input
                    name="password"
                    aria-label="New password"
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
