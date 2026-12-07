"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { buildTrainingWeekPreview } from "@/lib/training-week-preview";
import { uuidPattern } from "@/lib/training-offers";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { sendWeeklyTrainingPlanEmail } from "@/lib/booking-email";
import type { FormResult } from "@/app/auth/actions";

export async function saveTrainingOffer(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };

  let submitted: unknown;
  try {
    submitted = JSON.parse(String(form.get("plan_options") ?? "[]"));
  } catch {
    return { error: "Check the training plan options and try again." };
  }
  if (!Array.isArray(submitted) || submitted.length < 1 || submitted.length > 12)
    return { error: "Add between 1 and 12 training plans." };

  const toPence = (value: unknown): number => {
    const raw = String(value ?? "").trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return Number.NaN;
    const [pounds, fraction = ""] = raw.split(".");
    return Number(pounds) * 100 + Number((fraction + "00").slice(0, 2));
  };
  const plans: { name: string; duration_weeks: number; price_pence: number }[] = [];
  for (const option of submitted) {
    if (!option || typeof option !== "object")
      return { error: "Check each training plan and try again." };
    const item = option as Record<string, unknown>;
    const name = String(item.name ?? "").trim();
    const duration = Number(item.duration_weeks);
    const price = toPence(item.price_pounds);
    if (!name || name.length > 80)
      return { error: "Give each plan a name of up to 80 characters." };
    if (!Number.isInteger(duration) || duration < 1 || duration > 52)
      return { error: "Plan length must be from 1 to 52 weeks." };
    if (!Number.isInteger(price) || price < 1 || price > 999999)
      return { error: "Enter a valid price in pounds for each plan." };
    plans.push({ name, duration_weeks: duration, price_pence: price });
  }

  const monthlyRaw = String(form.get("monthly_price_pounds") ?? "").trim();
  const monthly = monthlyRaw === "" ? null : toPence(monthlyRaw);
  if (monthly !== null && (!Number.isInteger(monthly) || monthly < 1 || monthly > 999999))
    return { error: "Enter a valid monthly price in pounds, or leave it blank." };

  const { error } = await client.rpc("save_training_plan_setup", {
    p_plan_options: plans,
    p_monthly_price_pence: monthly,
  });
  if (error) return { error: "The training plan settings could not be saved." };
  revalidatePath("/dashboard/athlete/plans/setup");
  revalidatePath("/dashboard/athlete/plans");
  revalidatePath("/training-plans");
  return { message: "Training plan options saved." };
}
export type PlanSaveResult = FormResult & { recoverDraft?: boolean };
export async function savePlan(_: FormResult, form: FormData): Promise<PlanSaveResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };
  const title = String(form.get("title") ?? "").trim();
  const runnerId = String(form.get("runner_id") ?? "");
  const weeks = Number(form.get("duration_weeks"));
  const startsOn = String(form.get("starts_on") ?? "");
  const supportDays = Number(form.get("support_days"));
  const mode = form.get("save_mode");
  const draftId = String(form.get("draft_id") ?? "");
  const requestId = String(form.get("request_id") ?? "");
  const revision = String(form.get("revision") ?? "");
  const sessionsJson = String(form.get("sessions") ?? "[]");
  if (title.length < 1 || title.length > 120) return { error: "Add a plan name (up to 120 characters)." };
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return { error: "Choose a duration from 1 to 52 weeks." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || Number.isNaN(Date.parse(`${startsOn}T00:00:00Z`)) || !new Date(`${startsOn}T00:00:00Z`).toISOString().startsWith(startsOn)) return { error: "Choose a start date." };
  if (new Date(`${startsOn}T00:00:00Z`).getUTCDay() !== 1) return { error: "Choose a Monday as the plan start date." };
  if (mode !== "template" && mode !== "draft") return { error: "Choose whether to save a reusable plan or a runner draft." };
  if (mode === "draft" && !uuidPattern.test(runnerId)) return { error: "Enter the runner’s account ID to create their plan." };
  if (mode === "draft" && (!Number.isInteger(supportDays) || supportDays < 0 || supportDays > 365)) return { error: "Choose a support period from 0 to 365 days." };
  let sessions: { week_number: number; day_of_week: number; time_of_day: "AM"|"PM"; title: string; details: string }[];
  try { sessions = JSON.parse(sessionsJson); } catch { return { error: "The weekly plan data could not be read." }; }
  if (!Array.isArray(sessions) || sessions.length > 728 || sessions.some(s => !s || !Number.isInteger(s.week_number) || s.week_number < 1 || s.week_number > weeks || !Number.isInteger(s.day_of_week) || s.day_of_week < 0 || s.day_of_week > 6 || !["AM","PM"].includes(s.time_of_day) || typeof s.title !== "string" || s.title.length > 120 || typeof s.details !== "string" || s.details.length > 2000)) return { error: "One or more sessions are invalid." };
  const workouts = sessions.filter(s => s.title.trim());
  if (draftId) {
    if (mode !== "draft" || !uuidPattern.test(draftId) || !/^\d{1,9}$/.test(revision))
      return { error: "This draft could not be edited." };
    const { data: updated, error } = await client.rpc("edit_training_plan_draft", {
      p_coach_id: user.id, p_plan_id: draftId, p_runner_id: runnerId, p_revision: Number(revision),
      p_title: title, p_weeks: weeks, p_starts_on: startsOn, p_support_days: supportDays, p_sessions: workouts,
    });
    if (error) return { error: "We couldn’t confirm the save. Your edits are still here.", recoverDraft: true };
    if (updated !== true) return { error: "This draft changed or was approved. Your edits are still here.", recoverDraft: true };
    revalidatePath("/dashboard/athlete/plans");
    redirect("/dashboard/athlete/plans?saved=draft#runner-drafts");
  }
  if (requestId) {
    if (mode !== "draft" || !uuidPattern.test(requestId)) return { error: "Choose an accepted training request." };
    const { data: request, error: requestError } = await client.from("training_plan_requests")
      .select("runner_id").eq("id", requestId).eq("athlete_id", user.id).eq("status", "accepted").maybeSingle();
    if (requestError || request?.runner_id !== runnerId) return { error: "This request is no longer available." };
    const { data: runner, error: runnerError } = await adminClient().from("members").select("role").eq("id", runnerId).maybeSingle();
    if (runnerError || runner?.role !== "runner") return { error: "That runner account could not be found." };
    const { data: id, error } = await client.rpc("save_training_plan_from_request", {
      p_request_id: requestId, p_title: title, p_weeks: weeks, p_starts_on: startsOn,
      p_support_days: supportDays, p_sessions: workouts,
    });
    if (error || typeof id !== "string") return { error: "Could not save this request’s training plan. Please try again." };
    revalidatePath("/dashboard/athlete/plans");
    redirect(`/dashboard/athlete/plans?request=${requestId}&saved=request#plan-builder`);
  }
  if (mode === "draft") {
    const [{ data: booking }, { data: request }] = await Promise.all([
      client.from("bookings").select("id").eq("athlete_id", user.id).eq("runner_id", runnerId).limit(1).maybeSingle(),
      client.from("training_plan_requests").select("id").eq("athlete_id", user.id).eq("runner_id", runnerId).eq("status", "accepted").limit(1).maybeSingle(),
    ]);
    if (!booking && !request) return { error: "Choose a runner who booked you or whose training request you accepted." };
    const { data: runner } = await adminClient().from("members").select("role").eq("id", runnerId).maybeSingle();
    if (runner?.role !== "runner") return { error: "That runner account could not be found." };
  }
  const { data: plan, error } = await client.from("training_plans").insert({ coach_id: user.id, runner_id: mode === "draft" ? runnerId : null, title, duration_weeks: weeks, starts_on: startsOn, support_days: mode === "draft" ? supportDays : 0, status: mode === "draft" ? "draft" : "template" }).select("id").single();
  if (error || !plan) return { error: "Could not save the plan. Apply the training plan database update first." };
  if (workouts.length) {
    const { error: sessionsError } = await client.from("training_plan_sessions").insert(workouts.map(s => ({ ...s, plan_id: plan.id })));
    if (sessionsError) { await adminClient().from("training_plans").delete().eq("id", plan.id).eq("coach_id", user.id); return { error: "Could not save the plan sessions." }; }
  }
  revalidatePath("/dashboard/athlete/plans");
  return { message: mode === "template" ? "Saved to your reusable plans." : "Saved as a runner-specific draft." };
}

export async function approvePlanWeek(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };
  const id = String(form.get("plan_id") ?? "");
  const week = Number(form.get("week_number"));
  const fingerprint = String(form.get("preview_fingerprint") ?? "");
  if (!uuidPattern.test(id) || !Number.isInteger(week) || week < 1 || week > 52)
    return { error: "Invalid training plan week." };
  if (!/^[a-f0-9]{64}$/.test(fingerprint)) return { error: "Open the week preview before approving it." };
  const admin = adminClient();
  const token = randomUUID();
  const delivery = (action: "claim" | "release" | "finish") =>
    admin.rpc("change_training_week_delivery", {
      p_plan_id: id, p_week: week, p_coach_id: user.id, p_token: token, p_action: action,
    });
  const { data: claimed, error: claimError } = await delivery("claim");
  if (claimError) return { error: "Could not start approval. Refresh the page and check this week before retrying." };
  if (claimed === "first_week_required") return { error: "Approve week one before sending later weeks." };
  if (claimed === "sent") return { message: `Week ${week} was already approved and emailed.` };
  if (claimed === "pending") return { error: "Delivery is already in progress or could not be confirmed. If it stays pending, contact support before sending again." };
  if (claimed !== "claimed") return { error: "This runner plan could not be found." };
  const releaseUnsent = async (message: string): Promise<FormResult> => {
    const { data, error } = await delivery("release");
    return { error: !error && data === "released" ? message : "This week could not be unlocked. Contact support before sending again." };
  };
  const { data: plan, error: planError } = await client.from("training_plans").select("title,runner_id")
    .eq("id", id).eq("coach_id", user.id).in("status", ["draft", "active"]).maybeSingle();
  if (planError || !plan?.runner_id) return releaseUnsent("This runner plan could not be loaded. Please try again.");
  const [{ data: runner, error: runnerError }, { data: sessions, error: sessionsError }] = await Promise.all([
    admin.auth.admin.getUserById(plan.runner_id),
    client.from("training_plan_sessions").select("day_of_week,time_of_day,title,details")
      .eq("plan_id", id).eq("week_number", week).order("day_of_week").order("time_of_day"),
  ]);
  if (runnerError || sessionsError) return releaseUnsent("Could not load the runner or workouts. Please try again.");
  if (!runner?.user?.email) return releaseUnsent("The runner does not have an email address on their account.");
  if (!sessions?.length) return releaseUnsent("Add at least one workout to this week before approving it.");
  const preview = buildTrainingWeekPreview(plan.title, week, sessions);
  if (preview.fingerprint !== fingerprint)
    return releaseUnsent("The workouts changed after you opened this preview. Refresh and review them before sending.");
  let sent: boolean;
  try {
    sent = await sendWeeklyTrainingPlanEmail(runner.user.email, runner.user.user_metadata?.full_name || "runner", plan.title, week, preview.workouts, true);
  } catch {
    // The provider may have accepted the request. Retain the claim rather than send twice.
    revalidatePath("/dashboard/athlete/plans");
    return { error: "Email delivery could not be confirmed. Contact support before sending it again." };
  }
  if (!sent) return releaseUnsent("The email could not be sent. This week is still waiting for approval; try again.");
  const { error, data: finished } = await delivery("finish");
  if (error || finished !== "sent") {
    revalidatePath("/dashboard/athlete/plans");
    return { error: "The email was accepted, but Reppd could not confirm approval. Contact support before sending again." };
  }
  revalidatePath("/dashboard/athlete/plans");
  revalidatePath("/training-plans");
  return { message: `Week ${week} approved and emailed to the runner.` };
}

export async function updateRunnerCheckin(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "runner") return { error: "Runner access is required." };
  const id = String(form.get("session_id") ?? "");
  const status = String(form.get("status") ?? "");
  const note = String(form.get("runner_note") ?? "").trim();
  const distanceRaw = String(form.get("actual_distance_km") ?? "").trim();
  const durationRaw = String(form.get("actual_duration_minutes") ?? "").trim();
  const pace = String(form.get("actual_pace") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Invalid workout." };
  if (!['completed','modified','missed'].includes(status)) return { error: "Choose completed, modified or missed." };
  if (note.length > 1000) return { error: "Your note must be 1,000 characters or fewer." };
  const distance = distanceRaw === "" ? null : Number(distanceRaw);
  const duration = durationRaw === "" ? null : Number(durationRaw);
  if (distance !== null && (!Number.isFinite(distance) || distance < 0 || distance > 500)) return { error: "Enter distance in kilometres (up to 500), or leave it blank." };
  if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440)) return { error: "Enter duration in minutes (1 to 1,440), or leave it blank." };
  if (pace.length > 30 || (pace && !/^\d{1,2}:\d{2}(?:\/km)?$/i.test(pace))) return { error: "Enter pace as minutes:seconds per km, for example 4:30/km." };
  const { data, error } = await client.from("training_plan_sessions").update({ status, runner_note: note, actual_distance_km: distance, actual_duration_minutes: duration, actual_pace: pace }).eq("id", id).select("id").single();
  if (error || !data) return { error: "This workout could not be updated." };
  revalidatePath("/training-plans");
  revalidatePath("/dashboard");
  return { message: "Workout check-in saved for your coach." };
}

export async function saveCoachReply(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };
  const id = String(form.get("session_id") ?? "");
  const reply = String(form.get("coach_reply") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Invalid workout." };
  if (reply.length > 1000) return { error: "Reply must be 1,000 characters or fewer." };
  const { data, error } = await client.from("training_plan_sessions").update({ coach_reply: reply }).eq("id", id).select("id").single();
  if (error || !data) return { error: "Your reply could not be saved." };
  revalidatePath("/dashboard/athlete/plans");
  revalidatePath("/dashboard");
  return { message: "Reply saved." };
}

export async function saveGeneralCoachNote(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };
  const id = String(form.get("plan_id") ?? "");
  const note = String(form.get("coach_notes") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Invalid plan." };
  if (note.length > 2000) return { error: "General note must be 2,000 characters or fewer." };
  const { data, error } = await client.from("training_plans").update({ coach_notes: note }).eq("id", id).eq("coach_id", user.id).eq("status", "active").select("id").single();
  if (error || !data) return { error: "General note could not be saved." };
  revalidatePath("/dashboard/athlete/plans");
  revalidatePath("/dashboard");
  return { message: "General note saved for the runner." };
}

