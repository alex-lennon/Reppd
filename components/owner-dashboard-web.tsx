"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useCallback, useEffect, useState } from "react";

type CommissionData = {
  allTimePence: number;
  monthPence: number;
};
type OwnerResponse = {
  commission?: CommissionData;
  error?: string;
};

function money(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function OwnerDashboardWeb() {
  const [commission, setCommission] = useState<CommissionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const client = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      );
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Sign in again to view owner commission.");
      }

      const response = await fetch("/api/mobile/owner/dashboard", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const result = (await response.json().catch(() => null)) as OwnerResponse | null;
      if (!response.ok || !result?.commission) {
        throw new Error(result?.error || "Commission totals could not be loaded.");
      }
      setCommission(result.commission);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Commission totals could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="app-panel owner-dashboard-web">
      <h2>Commission earned</h2>
      {error && <p className="owner-notice" role="alert">{error}</p>}
      {loading && <p role="status">Loading commission…</p>}
      {!loading && !commission && (
        <button
          className="app-button app-button-secondary"
          type="button"
          onClick={() => void load()}
        >
          Try again
        </button>
      )}
      {commission && (
        <div className="owner-metrics">
          <Metric label="ALL TIME" value={money(commission.allTimePence)} />
          <Metric label="THIS MONTH" value={money(commission.monthPence)} />
        </div>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="owner-metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}
