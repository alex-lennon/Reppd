import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function listTrainingRequests(client: SupabaseClient, role: "runner" | "athlete", userId: string) {
  const ownerColumn = role === "runner" ? "runner_id" : "athlete_id";
  const query = () => client.from("training_plan_requests")
    .select("id,runner_id,runner_name,athlete_name,offer_name,duration_weeks,price_pence,runner_note,status")
    .eq(ownerColumn, userId).order("created_at", { ascending: false }).order("id").limit(50);
  // Keep long-standing pending requests visible even when recent history fills
  // the list. Preserve successful reads if the other group is unavailable.
  const [pending, history] = await Promise.all([
    query().eq("status", "pending"),
    query().neq("status", "pending"),
  ]);
  const past = history.data ?? [];
  const pastIds = new Set(past.map(request => request.id));
  return {
    requests: [...(pending.data ?? []).filter(request => !pastIds.has(request.id)), ...past],
    incomplete: Boolean(pending.error || history.error),
  };
}
