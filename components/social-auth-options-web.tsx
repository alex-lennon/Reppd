"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useState } from "react";

export function SocialAuthOptionsWeb({ next, signup = false, birthDate = "", disabled = false }: { next: string; signup?: boolean; birthDate?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState("");

  async function signIn(provider: "google" | "apple") {
    if (busy) return;
    setBusy(provider);
    setError("");
    try {
      if (signup) {
        const response = await fetch("/api/auth/pending-birth-date", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ birthDate }),
        });
        if (!response.ok) throw new Error("Enter your birth date before continuing.");
      }
      if (provider === "apple") {
        const response = await fetch("/api/auth/apple-ready", { cache: "no-store" });
        const readiness = await response.json().catch(() => null) as { ready?: boolean; reason?: string } | null;
        if (!response.ok || !readiness?.ready) {
          if (readiness?.reason === "missing-secret") throw new Error("apple_provider_missing_secret");
          throw new Error("apple_provider_unavailable");
        }
      }
      const client = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      );
      const destination = new URL("/auth/callback", window.location.origin);
      destination.searchParams.set("next", next);
      const { data, error: authError } = await client.auth.signInWithOAuth({
        provider,
        options: { redirectTo: destination.toString() },
      });
      if (authError) throw authError;
      if (!data.url) throw new Error("The sign-in page could not be opened.");
      window.location.assign(data.url);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Please try again.";
      setError(provider === "apple" && /missing oauth secret/i.test(message)
        ? "Apple sign-in is not configured for the website yet. Its Apple credentials need to be added in Supabase. You can continue with Google for now."
        : message === "apple_provider_missing_secret"
        ? "Apple sign-in is not configured for the website yet. Add the Apple OAuth secret in Supabase Auth → Providers → Apple. You can continue with Google for now."
        : message === "apple_provider_unavailable"
        ? "Apple sign-in is not ready for the website yet. You can continue with Google for now."
        : /provider.*not enabled|provider_disabled/i.test(message)
        ? `${provider === "apple" ? "Apple" : "Google"} sign-in is not enabled for this REPPD account yet.`
        : message);
      setBusy(null);
    }
  }

  return <div className="social-auth-options">
    <button type="button" className="social-auth-button" disabled={disabled || !!busy} onClick={() => void signIn("google")}>
      <span className="google-mark" aria-hidden="true">G</span>{busy === "google" ? "Connecting…" : `${signup ? "Sign up" : "Sign in"} with Google`}
    </button>
    <button type="button" className="social-auth-button" disabled={disabled || !!busy} onClick={() => void signIn("apple")}>
      <span className="apple-mark" aria-hidden="true"></span>{busy === "apple" ? "Connecting…" : `${signup ? "Sign up" : "Sign in"} with Apple`}
    </button>
    {error && <p role="alert" className="form-notice">{error}</p>}
  </div>;
}
