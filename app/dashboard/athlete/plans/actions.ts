"use server";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { sendWeeklyTrainingPlanEmail } from "@/lib/booking-email";
import type { FormResult } from "@/app/auth/actions";

export async function saveTrainingOffer(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };
  const durationWeeks = Number(form.get("default_duration_weeks"));
  const priceRaw = String(form.get("one_time_price_pounds") ?? "").trim();
  const monthlyRaw = String(form.get("monthly_price_pounds") ?? "").trim();
  const toPence = (value: string): number => {
    if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return Number.NaN;
    const [pounds, fraction = ""] = value.split(".");
    return Number(pounds) * 100 + Number((fraction + "00").slice(0, 2));
  };
  const price = toPence(priceRaw);
  const monthly = monthlyRaw === "" ? null : toPence(monthlyRaw);
  if (!Number.isInteger(durationWeeks) || durationWeeks < 1 || durationWeeks > 52) return { error: "Choose a plan length from 1 to 52 weeks." };
  if (!Number.isInteger(price) || price < 1 || price > 999999) return { error: "Enter a valid plan price in pounds." };
  if (monthly !== null && (!Number.isInteger(monthly) || monthly < 1 || monthly > 999999)) return { error: "Enter a valid monthly price in pounds, or leave it blank." };
  const { data: existing } = await client.from("training_plan_offers").select("support_days,additional_checkin_call_price_pence").eq("athlete_id", user.id).maybeSingle();
  const { error } = await client.from("training_plan_offers").upsert({
    athlete_id: user.id,
    default_duration_weeks: durationWeeks,
    one_time_price_pence: price,
    support_days: existing?.support_days ?? 28,
    monthly_price_pence: monthly,
    additional_checkin_call_price_pence: existing?.additional_checkin_call_price_pence ?? null,
  }, { onConflict: "athlete_id" });
  if (error) return { error: "The coaching settings could not be saved." };
  revalidatePath("/dashboard/athlete/plans");
  revalidatePath("/dashboard/athlete/plans/setup");
  revalidatePath("/training-plans");
  return { message: "Settings saved." };
}
export async function savePlan(_: FormResult, form: FormData): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Coach access is required." };
  const title = String(form.get("title") ?? "").trim();
  const runnerId = String(form.get("runner_id") ?? "");
  const weeks = Number(form.get("duration_weeks"));
  const startsOn = String(form.get("starts_on") ?? "");
  const supportDays = Number(form.get("support_days"));
  const mode = form.get("save_mode");
  const sessionsJson = String(form.get("sessions") ?? "[]");
  if (title.length < 1 || title.length > 120) return { error: "Add a plan name (up to 120 characters)." };
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return { error: "Choose a duration from 1 to 52 weeks." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || Number.isNaN(Date.parse(`${startsOn}T00:00:00Z`))) return { error: "Choose a start date." };
  if (new Date(`${startsOn}T00:00:00Z`).getUTCDay() !== 1) return { error: "Choose a Monday as the plan start date." };
  if (mode !== "template" && mode !== "draft") return { error: "Choose whether to save a reusable plan or a runner draft." };
  if (mode === "draft" && !/^[0-9a-f-]{36}$/i.test(runnerId)) return { error: "Enter the runner’s account ID to create their plan." };
  let sessions: { week_number: number; day_of_week: number; time_of_day: "AM"|"PM"; title: string; details: string }[];
  try { sessions = JSON.parse(sessionsJson); } catch { return { error: "The weekly plan data could not be read." }; }
  if (!Array.isArray(sessions) || sessions.length > 728 || sessions.some(s => !Number.isInteger(s.week_number) || s.week_number < 1 || s.week_number > weeks || !Number.isInteger(s.day_of_week) || s.day_of_week < 0 || s.day_of_week > 6 || !["AM","PM"].includes(s.time_of_day) || typeof s.title !== "string" || s.title.length > 120 || typeof s.details !== "string" || s.details.length > 2000)) return { error: "One or more sessions are invalid." };
  if (mode === "draft") {
    const { data: runner } = await client.from("members").select("id,role").eq("id", runnerId).maybeSingle();
    if (!runner || runner.role !== "runner") return { error: "That runner account could not be found." };
  }
  const { data: plan, error } = await client.from("training_plans").insert({ coach_id: user.id, runner_id: mode === "draft" ? runnerId : null, title, duration_weeks: weeks, starts_on: startsOn, support_days: mode === "draft" ? supportDays : 0, status: mode === "draft" ? "draft" : "template" }).select("id").single();
  if (error || !plan) return { error: "Could not save the plan. Apply the training plan database update first." };
  if (sessions.length) {
    const { error: sessionsError } = await client.from("training_plan_sessions").insert(sessions.filter(s => s.title.trim()).map(s => ({ ...s, plan_id: plan.id })));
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
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(week) || week < 1 || week > 52) return { error: "Invalid training plan week." };
  const { data: plan } = await client.from("training_plans").select("id,title,duration_weeks,starts_on,runner_id,status").eq("id", id).eq("coach_id", user.id).in("status", ["draft", "active"]).maybeSingle();
  if (!plan || !plan.runner_id || week > plan.duration_weeks) return { error: "This runner plan could not be found." };
  const admin = adminClient();
  const { data: previous } = await admin.from("training_plan_email_sends").select("id").eq("plan_id", id).eq("week_number", week).maybeSingle();
  if (previous) return { error: "This week has already been emailed." };
  const [{ data: runner }, { data: sessions }] = await Promise.all([
    admin.auth.admin.getUserById(plan.runner_id),
    client.from("training_plan_sessions").select("day_of_week,time_of_day,title,details").eq("plan_id", id).eq("week_number", week).order("day_of_week").order("time_of_day"),
  ]);
  if (!runner?.user?.email) return { error: "The runner does not have an email address on their account." };
  if (!sessions?.length) return { error: "Add at least one workout to this week before approving it." };
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const sent = await sendWeeklyTrainingPlanEmail(runner.user.email, runner.user.user_metadata?.full_name || "runner", plan.title, week, sessions.map(s => ({ day: weekdays[s.day_of_week], period: s.time_of_day, title: s.title, details: s.details })));
  if (!sent) return { error: "The email could not be sent. The plan is still waiting for approval; try again." };
  const { error: logError } = await admin.from("training_plan_email_sends").insert({ plan_id: id, week_number: week, sent_by: user.id });
  if (logError) return { error: "The email was sent, but Reppd could not record it. Contact support before sending again." };
  if (plan.status === "draft") {
    const { error } = await client.from("training_plans").update({ status: "active" }).eq("id", id).eq("coach_id", user.id).eq("status", "draft");
    if (error) return { error: "The email was sent, but the plan could not be published. Contact support." };
  }
  revalidatePath("/dashboard/athlete/plans");
  revalidatePath("/dashboard");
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

