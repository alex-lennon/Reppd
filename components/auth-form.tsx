"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { authenticate } from "@/app/auth/actions";
import { BrandLogo } from "@/components/brand-logo";
import { SocialAuthOptionsWeb } from "@/components/social-auth-options-web";
export function AuthForm({
  mode,
  enabled = false,
  confirmationFailed = false,
  passwordUpdated = false,
  next = "/",
}: {
  mode: "signup" | "login";
  enabled?: boolean;
  confirmationFailed?: boolean;
  passwordUpdated?: boolean;
  next?: string;
}) {
  const signup = mode === "signup";
  const [show, setShow] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [state, action, pending] = useActionState(
    authenticate.bind(null, mode),
    {},
  );
  return (
    <div className="auth-page">
      <section className="auth-content">
        <div className="auth-form-wrap">
          <Link href="/" className="auth-wordmark" aria-label="REPPD home"><BrandLogo className="logo-wordmark" /></Link>
          <h1>{signup ? "Create an account" : "Log in"}</h1>
          {!enabled && (
            <p className="form-notice">
              {signup
                ? "Registration opens soon. Existing members can log in below."
                : "Accounts aren’t open yet. You can browse the athletes while we finish setup."}
            </p>
          )}
          {confirmationFailed && (
            <p role="alert" className="form-notice">
              That confirmation link has expired or is invalid. Try logging in,
              or request help.
            </p>
          )}
          {passwordUpdated && (
            <p role="status" className="form-success">
              Password updated. You can log in now.
            </p>
          )}
          {signup && <label className="auth-age-check"><input type="checkbox" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} /> I confirm I am at least 13 years old.</label>}
          <SocialAuthOptionsWeb next={next} signup={signup} disabled={!enabled || (signup && !ageConfirmed)} />
          <form action={action}>
            <input type="hidden" name="next" value={next} />
            {signup && <input type="hidden" name="age_confirmed" value={ageConfirmed ? "yes" : "no"} />}
            {signup && (
              <label>
                Name
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                  required
                  disabled={!enabled || pending}
                />
              </label>
            )}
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
            <label>
              Password
              <span className="password-field">
                <input
                  name="password"
                  aria-label="Password"
                  type={show ? "text" : "password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  minLength={signup ? 12 : 1}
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
              {signup && <small>At least 12 characters.</small>}
            </label>
            <button
              className="button dark auth-submit"
              disabled={!enabled || pending}
            >
              {pending ? "Please wait…" : signup ? "Create account" : "Log in"}
            </button>
            {!signup && enabled && (
              <Link className="forgot-button" href="/forgot-password">
                Forgot password?
              </Link>
            )}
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
          <p className="auth-switch">
            {signup ? "Already registered?" : "New to REPPD?"}{" "}
            <Link
              href={`${signup ? "/login" : "/signup"}?next=${encodeURIComponent(next)}`}
            >
              {signup ? "Log in" : "Create an account"}
            </Link>
          </p>
          {signup && (
            <p className="auth-legal">
              By creating an account, you agree to the{" "}
              <Link href="/terms">booking terms</Link> and acknowledge the{" "}
              <Link href="/privacy">privacy notice</Link>. You must be at
              least 13 to create an account.
            </p>
          )}
          <p className="athlete-apply-note">
            Elite athlete accounts are invitation-only.
          </p>
        </div>
      </section>
    </div>
  );
}
