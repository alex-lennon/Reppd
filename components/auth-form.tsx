"use client";
import Link from "next/link";
import { useState } from "react";
export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const signup = mode === "signup";
  const [show, setShow] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [forgot, setForgot] = useState(false);
  return (
    <div className="auth-page">
      <aside className="auth-brand">
        <div className="eyebrow">RUNNING IS PERSONAL. SO IS PROGRESS.</div>
        <h2>
          Your miles.
          <br />
          Their experience.
          <br />
          <em>New perspective.</em>
        </h2>
        <p>Connect with the runners who know what it takes.</p>
        <img
          src="/images/hero.jpg"
          alt="A runner training on an outdoor track"
        />
        <span className="eyebrow auth-brand-footer">
          REPPD / RUNNING, SHARED.
        </span>
      </aside>
      <section className="auth-content">
        <Link href="/athletes" className="auth-back">
          ← Back to athletes
        </Link>
        <div className="auth-form-wrap">
          <span className="eyebrow">
            {signup ? "YOUR NEXT CHAPTER" : "GOOD TO SEE YOU AGAIN"}
          </span>
          <h1>{signup ? "Join REPPD." : "Welcome back."}</h1>
          <p>
            {signup
              ? "A little perspective can take you a long way."
              : "Find your next running conversation."}
          </p>
          <div className="form-notice">
            Stage 1 preview. Use made-up details to try the form. Nothing is
            sent or saved, and no account is created.
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
          >
            {signup && (
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  placeholder="Your name"
                  onChange={() => setSubmitted(false)}
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                onChange={() => setSubmitted(false)}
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
                  minLength={signup ? 8 : undefined}
                  required
                  placeholder={
                    signup ? "At least 8 characters" : "Your password"
                  }
                  onChange={() => setSubmitted(false)}
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  aria-pressed={show}
                  onClick={() => setShow(!show)}
                >
                  {show ? "Hide" : "Show"}
                </button>
              </span>
            </label>
            {!signup && (
              <button
                type="button"
                className="forgot-button"
                onClick={() => setForgot(!forgot)}
              >
                Forgot password?
              </button>
            )}
            {forgot && (
              <p className="form-notice" role="status">
                Password reset will be available when real accounts are
                connected. No reset email has been sent.
              </p>
            )}
            <button className="button dark auth-submit" type="submit">
              {signup ? "Try signup" : "Try login"} <span>↗</span>
            </button>
            {submitted && (
              <div className="form-success" role="status">
                <strong>
                  {signup ? "Signup form checked." : "Login form checked."}
                </strong>
                <p>
                  {signup
                    ? "Your demo details passed validation. No account has been created."
                    : "This demo has not authenticated you. Real login is coming in a later stage."}
                </p>
                <Link href="/athletes" className="text-link">
                  Keep exploring athletes ↗
                </Link>
              </div>
            )}
          </form>
          <p className="auth-switch">
            {signup ? "Already have an account?" : "New to REPPD?"}{" "}
            <Link href={signup ? "/login" : "/signup"}>
              {signup ? "Log in" : "Join REPPD"}
            </Link>
          </p>
          {signup && (
            <p className="athlete-apply-note">
              An elite runner? Athlete applications and manual approval will
              open in a later stage.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
