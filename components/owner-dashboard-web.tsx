"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useCallback, useEffect, useState } from "react";

type OwnerProfile = {
  athleteId: string;
  name: string;
  status: string;
  headline: string;
  location: string;
  hasPhoto: boolean;
  paymentStatus: string | null;
};
type OwnerAccount = { id: string; email: string; name: string; role: "runner" | "athlete" };
type OwnerData = {
  profiles: OwnerProfile[];
  invitations: { email: string; name: string; invitedAt: string }[];
  counts: { athletes: number; toReview: number; runnerAccounts: number; invitations: number };
  commission: { allTimePence: number; monthPence: number; estimatedBookingCount: number };
};
type OwnerResponse = Partial<OwnerData> & { error?: string; message?: string; account?: OwnerAccount };

function money(pence: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}

export function OwnerDashboardWeb() {
  const [data, setData] = useState<OwnerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [payoutAthlete, setPayoutAthlete] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [account, setAccount] = useState<OwnerAccount | null>(null);

  const request = useCallback(async (method: "GET" | "POST", payload?: Record<string, unknown>) => {
    const client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
    const { data: { session } } = await client.auth.getSession();
    if (!session?.access_token) throw new Error("Sign in again to use owner tools.");
    const response = await fetch("/api/mobile/owner/dashboard", {
      method,
      headers: { Authorization: `Bearer ${session.access_token}`, ...(payload ? { "Content-Type": "application/json" } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const result = await response.json().catch(() => null) as OwnerResponse | null;
    if (!response.ok || !result) throw new Error(result?.error || "Owner tools could not be loaded.");
    return result;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request("GET");
      if (result.profiles && result.invitations && result.counts && result.commission) setData(result as OwnerData);
      else throw new Error("The owner dashboard returned incomplete information.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Owner tools could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);

  const act = async (payload: Record<string, unknown>) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request("POST", payload);
      if (result.message) setNotice(result.message);
      if (payload.action === "invite") { setName(""); setEmail(""); }
      if (payload.action === "search-account") setAccount(result.account ?? null);
      if (payload.action === "approve-account") setAccount(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The owner action could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const setupPayouts = async (athleteId: string) => {
    setPayoutAthlete(athleteId); setError(""); setNotice("");
    try {
      const client = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      );
      const { data: { session } } = await client.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in again to continue.");
      const response = await fetch("/api/mobile/athlete/stripe-onboarding", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ athleteId }),
      });
      const result = await response.json().catch(() => null) as { url?: string; error?: string } | null;
      if (!response.ok || !result?.url) throw new Error(result?.error || "Live payout setup could not be opened.");
      window.location.assign(result.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Live payout setup could not be opened.");
      setPayoutAthlete("");
    }
  };

  return <section className="app-panel owner-dashboard-web">
    <h2>Manage REPPD.</h2>
    <p>Review athlete profiles, invite athletes, and approve athlete access by email.</p>
    {error && <p className="owner-notice" role="alert">{error}</p>}
    {notice && <p className="owner-notice" role="status">{notice}</p>}
    {loading && <p role="status">Loading owner tools…</p>}
    {!loading && !data && <button className="app-button app-button-secondary" type="button" onClick={() => void load()}>Try again</button>}
    {data && <>
      <div className="owner-metrics">
        <Metric label="ATHLETES" value={data.counts.athletes} />
        <Metric label="TO REVIEW" value={data.counts.toReview} />
        <Metric label="RUNNERS" value={data.counts.runnerAccounts} />
        <Metric label="INVITES" value={data.counts.invitations} />
      </div>
      <section className="owner-subsection">
        <h3>Commission earned</h3>
        <div className="owner-metrics"><Metric label="ALL TIME" value={money(data.commission.allTimePence)} /><Metric label="THIS MONTH" value={money(data.commission.monthPence)} /></div>
        <p>{data.commission.estimatedBookingCount ? `Includes a 20% estimate for ${data.commission.estimatedBookingCount} paid booking${data.commission.estimatedBookingCount === 1 ? "" : "s"} without a recorded fee.` : "Based on recorded fees from paid bookings."}</p>
      </section>
      <section className="owner-subsection">
        <h3>Invite an athlete</h3>
        <label>Athlete name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} autoComplete="name" /></label>
        <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" /></label>
        <button className="app-button" type="button" disabled={busy || !name.trim() || !email.trim()} onClick={() => void act({ action: "invite", name, email })}>{busy ? "Please wait…" : "Send invitation"}</button>
      </section>
      <section className="owner-subsection">
        <h3>Athlete profiles</h3>
        {!data.profiles.length && <p>No athlete profiles yet.</p>}
        {data.profiles.map((profile) => <article className="owner-item" key={profile.athleteId}>
          <strong>{profile.name}</strong>
          <p>{profile.status.toUpperCase()} · {profile.location || "Location not set"} · {profile.hasPhoto ? "Photo added" : "Photo missing"}</p>
          {profile.headline && <p>{profile.headline}</p>}
          {profile.paymentStatus === "active" ? <p>LIVE PAYOUTS READY</p> : <button className="app-button app-button-secondary" type="button" disabled={!!payoutAthlete} onClick={() => void setupPayouts(profile.athleteId)}>{payoutAthlete === profile.athleteId ? "Opening Stripe…" : profile.paymentStatus ? "Continue payout setup" : "Set up live payouts"}</button>}
          {profile.status === "pending" && <div className="owner-actions"><button className="app-button" type="button" disabled={busy} onClick={() => void act({ action: "review", id: profile.athleteId, approve: true })}>Approve profile</button><button className="app-button app-button-secondary" type="button" disabled={busy} onClick={() => void act({ action: "review", id: profile.athleteId, approve: false })}>Send back</button></div>}
        </article>)}
      </section>
      <section className="owner-subsection">
        <h3>Approve athlete access</h3>
        <p>Search for one existing account by email, then approve that account.</p>
        <label>Account email<input type="email" value={accountEmail} onChange={(event) => { setAccountEmail(event.target.value); setAccount(null); }} maxLength={254} autoComplete="email" /></label>
        <button className="app-button app-button-secondary" type="button" disabled={busy || !accountEmail.trim()} onClick={() => { setAccount(null); void act({ action: "search-account", email: accountEmail }); }}>Search account</button>
        {account && <article className="owner-item"><strong>{account.name}</strong><p>{account.email}</p>{account.role === "athlete" ? <p>This account already has athlete access.</p> : <button className="app-button" type="button" disabled={busy} onClick={() => void act({ action: "approve-account", email: account.email })}>Approve athlete access</button>}</article>}
      </section>
      <section className="owner-subsection">
        <h3>Pending invitations</h3>
        {!data.invitations.length && <p>No pending invitations.</p>}
        {data.invitations.map((invite) => <article className="owner-item" key={invite.email}><strong>{invite.name}</strong><p>{invite.email}</p><p>Invited {new Date(invite.invitedAt).toLocaleDateString("en-GB")}</p></article>)}
      </section>
    </>}
  </section>;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="owner-metric"><strong>{value}</strong><span>{label}</span></div>;
}
