"use client";

import { useState, type FormEvent } from "react";
import {
  enableAthleteByEmail,
  searchAthleteAccount,
} from "./actions";
import styles from "@/app/dashboard/dashboard.module.css";
import type { OwnerAccountMatch } from "@/lib/owner-athlete-access";

export function AthleteAccessSearch() {
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<OwnerAccountMatch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setAccount(null);
    const result = await searchAthleteAccount(email);
    setAccount(result.account ?? null);
    setError(result.error ?? "");
    setBusy(false);
  }

  async function approve() {
    if (!account) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = await enableAthleteByEmail(account.email);
    if (result.error) setError(result.error);
    else {
      setMessage(result.message ?? "Athlete access approved.");
      setAccount({ ...account, role: "athlete" });
    }
    setBusy(false);
  }

  return (
    <section>
      <h2>Approve athlete access</h2>
      <p>Search for one existing account by email, then approve that account.</p>
      <form onSubmit={search}>
        <fieldset disabled={busy}>
          <label>
            Account email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={254}
              autoComplete="off"
            />
          </label>
          <button className="button dark" type="submit">
            {busy ? "Searching…" : "Search account"}
          </button>
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {account && (
        <div className={styles.row}>
          <strong>{account.name}</strong>
          <p>{account.email}</p>
          {account.role === "athlete" ? (
            <p>This account already has athlete access.</p>
          ) : (
            <button
              className="button dark"
              type="button"
              disabled={busy}
              onClick={() => void approve()}
            >
              {busy ? "Approving…" : "Approve athlete access"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
