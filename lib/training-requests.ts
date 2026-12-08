import "server-only";

import { findAthlete } from "@/lib/athlete-data";
import { getTrainingOffers, uuidPattern } from "@/lib/training-offers";
import { adminClient } from "@/lib/supabase/admin";

type Actor = { id: string; role: string; name?: string | null };
type Failure = { ok: false; status: number; error: string };
function failed(status: number, error: string): Failure {
  return { ok: false, status, error };
}

export async function createTrainingRequest(
  actor: Actor,
  input: { slug: string; key: string; note: string; reviewed?: { pence: number; weeks: number | null; name: string } },
): Promise<Failure | { ok: true; alreadyPending: boolean }> {
  if (actor.role !== "runner") return failed(403, "Use a runner account to request training.");
  const { slug, key } = input;
  const note = input.note.trim();
  if (!slug || slug.length > 160 || (key !== "monthly" && !uuidPattern.test(key)) || note.length > 500)
    return failed(400, "Check your request and try again.");

  const athlete = await findAthlete(slug);
  if (!athlete || !uuidPattern.test(athlete.id) || athlete.id === actor.id)
    return failed(404, "This athlete is not accepting training requests.");
  const offer = (await getTrainingOffers(athlete.id)).find(item => item.key === key);
  if (!offer || (input.reviewed && (input.reviewed.pence !== offer.pricePence || input.reviewed.weeks !== offer.weeks || input.reviewed.name !== offer.name)))
    return failed(409, "This offer has changed. Return to the athlete’s profile and try again.");

  const { error } = await adminClient().from("training_plan_requests").insert({
    runner_id: actor.id,
    athlete_id: athlete.id,
    runner_name: String(actor.name || "Runner").slice(0, 120),
    athlete_name: athlete.name.slice(0, 120),
    offer_key: offer.key,
    offer_name: offer.name,
    duration_weeks: offer.weeks,
    price_pence: offer.pricePence,
    runner_note: note,
  });
  if (error?.code === "23505") return { ok: true, alreadyPending: true };
  if (error) return failed(503, "Your request could not be saved. Please try again.");
  return { ok: true, alreadyPending: false };
}

export async function changeTrainingRequest(
  actor: Actor, id: string, decision: string,
): Promise<Failure | { ok: true }> {
  const runnerCancel = actor.role === "runner" && decision === "cancelled";
  const athleteDecision = actor.role === "athlete" && (decision === "accepted" || decision === "declined");

  if (!uuidPattern.test(id) || (!runnerCancel && !athleteDecision))
    return failed(403, "You can’t change this request.");
  const { data, error } = await adminClient().from("training_plan_requests")
    .update({ status: decision })
    .eq("id", id)
    .eq(runnerCancel ? "runner_id" : "athlete_id", actor.id)
    .eq("status", "pending")
    .select("id").maybeSingle();
  if (error || !data) return failed(409, "This request could not be updated. It may already have a response.");
  return { ok: true };
}
