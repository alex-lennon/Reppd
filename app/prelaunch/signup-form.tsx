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
      <p className={styles.success} role="status">
        YOU’RE ON THE LIST. SEE YOU AT THE START LINE.
      </p>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.srOnly} htmlFor="launch-email">Email address</label>
      <input
        id="launch-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="EMAIL ADDRESS"
        maxLength={254}
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <button type="submit" disabled={status === "sending"}>
        {status === "sending" ? "ADDING YOU…" : "GET THE LAUNCH EMAIL"}
        <span aria-hidden="true">↗</span>
      </button>
      {status === "error" && (
        <p className={styles.error} role="alert">
          Couldn’t add you just now. Please try again.
        </p>
      )}
    </form>
  );
}
