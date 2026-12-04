"use server";

import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/auth/actions";
import { requireAccount } from "@/lib/account";
import { findAthlete } from "@/lib/athlete-data";
import { getTrainingOffers, uuidPattern } from "@/lib/training-offers";
import { adminClient } from "@/lib/supabase/admin";

function refreshPlans() {
  revalidatePath("/training-plans");
  revalidatePath("/dashboard/athlete/plans");
}

export async function requestTrainingPlan(_: FormResult, form: FormData): Promise<FormResult> {
  const { user, profile } = await requireAccount();
  if (profile.role !== "runner") return { error: "Use a runner account to request training." };
  const slug = String(form.get("athlete_slug") ?? "");
  const key = String(form.get("offer_key") ?? "");
  const note = String(form.get("runner_note") ?? "").trim();
  if (!slug || slug.length > 160 || (key !== "monthly" && !uuidPattern.test(key)) || note.length > 500)
    return { error: "Check your request and try again." };

  const athlete = await findAthlete(slug);
  if (!athlete || !uuidPattern.test(athlete.id) || athlete.id === user.id)
    return { error: "This athlete is not accepting training requests." };
  const offer = (await getTrainingOffers(athlete.id)).find(item => item.key === key);
  if (!offer) return { error: "This offer has changed. Return to the athlete’s profile and try again." };

  const { error } = await adminClient().from("training_plan_requests").insert({
    runner_id: user.id,
    athlete_id: athlete.id,
    runner_name: String(profile.full_name || "Runner").slice(0, 120),
    athlete_name: athlete.name.slice(0, 120),
    offer_key: offer.key,
    offer_name: offer.name,
    duration_weeks: offer.weeks,
    price_pence: offer.pricePence,
    runner_note: note,
  });
  if (error?.code === "23505") return { error: "You already have a pending request for this offer." };
  if (error) return { error: "Your request could not be saved. Please try again." };
  refreshPlans();
  return { message: "Request sent. Check Training Plans for the athlete’s response. You haven’t been charged." };
}

export async function respondToTrainingRequest(_: FormResult, form: FormData): Promise<FormResult> {
  const { user, profile } = await requireAccount();
  const id = String(form.get("id") ?? "");
  const decision = String(form.get("decision") ?? "");
  const runnerCancel = profile.role === "runner" && decision === "cancelled";
  const athleteDecision = profile.role === "athlete" && (decision === "accepted" || decision === "declined");

  if (!uuidPattern.test(id) || (!runnerCancel && !athleteDecision))
    return { error: "You can’t change this request." };
  const { data, error } = await adminClient().from("training_plan_requests")
    .update({ status: decision })
    .eq("id", id)
    .eq(runnerCancel ? "runner_id" : "athlete_id", user.id)
    .eq("status", "pending")
    .select("id").maybeSingle();
  if (error || !data) return { error: "This request could not be updated. It may already have a response." };
  refreshPlans();
  return { message: "Request updated." };
}
