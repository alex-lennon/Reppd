"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/auth/actions";
import { requireAccount } from "@/lib/account";
import { createTrainingRequest, changeTrainingRequest } from "@/lib/training-requests";

function refreshPlans() {
  revalidatePath("/training-plans");
  revalidatePath("/dashboard/athlete/plans");
}

export async function requestTrainingPlan(_: FormResult, form: FormData): Promise<FormResult> {
  const { user, profile } = await requireAccount();
  const result = await createTrainingRequest({ id: user.id, role: profile.role, name: profile.full_name }, {
    slug: String(form.get("athlete_slug") ?? ""),
    key: String(form.get("offer_key") ?? ""),
    note: String(form.get("runner_note") ?? ""),
  });
  if (!result.ok) return { error: result.error };
  if (result.alreadyPending) redirect("/training-plans#training-requests");
  refreshPlans();
  redirect("/training-plans?request=sent#training-requests");
}

export async function respondToTrainingRequest(_: FormResult, form: FormData): Promise<FormResult> {
  const { user, profile } = await requireAccount();
  const result = await changeTrainingRequest({ id: user.id, role: profile.role },
    String(form.get("id") ?? ""), String(form.get("decision") ?? ""));
  if (!result.ok) return { error: result.error };
  refreshPlans();
  return { message: "Request updated." };
}
