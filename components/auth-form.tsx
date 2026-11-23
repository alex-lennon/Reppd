"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { authenticate } from "@/app/auth/actions";
import { BrandLogo } from "@/components/brand-logo";
import { SocialAuthOptionsWeb } from "@/components/social-auth-options-web";
import { isValidBirthDate, londonToday } from "@/lib/age";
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
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const birthDateValid = isValidBirthDate(birthDate);
  const [emailLoginOpen, setEmailLoginOpen] = useState(confirmationFailed || passwordUpdated);
  const [state, action, pending] = useActionState(
    authenticate.bind(null, mode),
    {},
  );
  if (!signup && !emailLoginOpen) {
    return (
      <section className="auth-welcome" aria-label="Welcome to REPPD">
        <div className="auth-welcome-inner">
          <div className="auth-welcome-hero">
            <div className="auth-welcome-grain" aria-hidden="true">
              {[[7,16,2],[17,8,1],[29,23,1],[44,7,2],[61,17,1],[83,11,2],[94,31,1],[12,42,1],[35,51,2],[76,48,1],[89,62,2],[22,72,1],[55,84,1],[6,91,2],[71,93,1],[47,36,1]].map(([left, top, size], index) => (
                <span key={index} style={{ left: `${left}%`, top: `${top}%`, width: size, height: size }} />
              ))}
            </div>
            <BrandLogo className="auth-welcome-logo" />
          </div>
          <div className="auth-welcome-actions">
            <button type="button" className="auth-welcome-button" onClick={() => setEmailLoginOpen(true)}>Log in</button>
            <Link className="auth-welcome-button" href={`/signup?next=${encodeURIComponent(next)}`}>Create account</Link>
            <SocialAuthOptionsWeb next={next} disabled={!enabled} />
          </div>
        </div>
      </section>
    );
  }
  return (
    <div className="auth-page">
      <section className="auth-content">
        <div className="auth-form-wrap">
          {!signup && <button type="button" className="auth-back-button" onClick={() => setEmailLoginOpen(false)}>← Back</button>}
          <Link href="/" className="auth-wordmark" aria-label="REPPD home"><BrandLogo className="logo-wordmark" /></Link>
          <h1>{signup ? "Create an athlete account" : "Log in"}</h1>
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
          <SocialAuthOptionsWeb next={next} signup={signup} birthDate={birthDate} disabled={!enabled || (signup && !birthDateValid)} />
          <form action={action}>
            <input type="hidden" name="next" value={next} />
            {state.error && (
              <p role="alert" className="form-notice">
                {state.error}
              </p>
            )}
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
            {signup && (
              <label>
                Date of birth
                <input
                  name="birth_date"
                  type="date"
                  autoComplete="bday"
                  max={londonToday()}
                  value={birthDate}
                  onChange={(event) => setBirthDate(event.target.value)}
                  required
                  disabled={!enabled || pending}
                />
                <small>You must be at least 13 to create an account.</small>
              </label>
            )}
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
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
          {signup && (
            <p className="athlete-apply-note">
              New accounts are currently athlete accounts.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
