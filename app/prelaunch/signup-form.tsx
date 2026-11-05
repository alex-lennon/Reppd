"use client";

import { useState, type FormEvent } from "react";
import styles from "./prelaunch.module.css";

export function PrelaunchSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    try {
      const response = await fetch("/api/prelaunch-signups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) throw new Error("Signup failed");
      setStatus("success");
      setEmail("");
    } catch {
      setStatus("error");
    }
  }

  if (status === "success") {
    return (
      <div className={styles.success} role="status">
        <span className={styles.successCheck} aria-hidden="true">✓</span>
        <span>YOU’RE ON THE LIST.</span>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.srOnly} htmlFor="launch-email">Email</label>
      <input
        id="launch-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="EMAIL"
        maxLength={254}
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <button type="submit" disabled={status === "sending"}>
        {status === "sending" ? "ADDING YOU…" : "SUBMIT"}
      </button>
      {status === "error" && (
        <p className={styles.error} role="alert">
          Couldn’t add you just now. Please try again.
        </p>
      )}
    </form>
  );
}
