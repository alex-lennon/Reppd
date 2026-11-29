"use server";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import {
  field,
  sessionInput,
  availabilitySlotsInput,
} from "@/lib/account-validation";
import type { FormResult } from "@/app/auth/actions";

export async function saveProfile(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  try {
    const full_name = field(form, "full_name", 100);
    if (!full_name) return { error: "Enter your name." };
    const changes =
      profile.role === "athlete" && form.has("bio")
        ? { full_name, bio: field(form, "bio", 2000) }
        : { full_name };
    const { data, error } = await client
      .from("members")
      .update(changes)
      .eq("id", user.id)
      .select("id")
      .single();
    if (error || !data) return { error: "Your changes couldn’t be saved." };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/athlete");
    return { message: "Saved." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Check your details." };
  }
}
export async function addSession(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete")
    return { error: "An athlete invitation is required." };
  try {
    const values = sessionInput(form);
    const id = form.get("id");
    const query =
      typeof id === "string" && id
        ? client
            .from("session_types")
            .update(values)
            .eq("id", id)
            .eq("athlete_id", user.id)
        : client
            .from("session_types")
            .insert({ ...values, athlete_id: user.id });
    const { error, data } = await query.select("id").single();
    if (error || !data) return { error: "The session couldn’t be saved." };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/athlete");
    return {
      message:
        "Session saved. Existing reservations keep their original price and duration.",
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Check your session." };
  }
}
export async function addAvailability(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete")
    return { error: "An athlete invitation is required." };
  try {
    const windows = availabilitySlotsInput(form);
    const id = form.get("id");
    if (typeof id === "string" && id) {
      const { data: original, error: loadError } = await client.from("weekly_availability").select("id,day_of_week,start_time,end_time").eq("id", id).eq("athlete_id", user.id).single();
      if (loadError || !original) return { error: "That availability window could not be loaded." };
      if (windows.some((window) => window.day_of_week !== original.day_of_week))
        return { error: "Keep edited slots on the same weekday." };
      const { error: updateError } = await client.from("weekly_availability").update(windows[0]).eq("id", id).eq("athlete_id", user.id);
      if (updateError) return { error: "That hourly slot overlaps another availability window." };
      if (windows.length > 1) {
        const { error: insertError } = await client.from("weekly_availability").insert(windows.slice(1).map((window) => ({ ...window, athlete_id: user.id })));
        if (insertError) {
          await client.from("weekly_availability").update({ day_of_week: original.day_of_week, start_time: original.start_time, end_time: original.end_time }).eq("id", id).eq("athlete_id", user.id);
          return { error: "Those slots overlap another window and couldn’t be saved." };
        }
      }
    } else {
      const { error: insertError } = await client.from("weekly_availability").insert(windows.map((window) => ({ ...window, athlete_id: user.id })));
      if (insertError) return { error: "Those slots overlap another window and couldn’t be saved." };
    }
    if (!windows.length)
      return {
        error: "Select at least one hourly slot.",
      };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/athlete");
    return {
      message: "Availability saved. Existing reservations are unchanged.",
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Check the times." };
  }
}
export async function addUnavailableDate(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "An athlete invitation is required." };
  const days = form.getAll("day");
  const today = new Date().toISOString().slice(0, 10);
  if (!days.length || days.some((day) => {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return true;
    const parsed = new Date(`${day}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day || day < today;
  }))
    return { error: "Choose one or more valid dates." };
  const uniqueDays = [...new Set(days as string[])];
  if (uniqueDays.length !== days.length) return { error: "Choose each date once." };
  const { error } = await client.from("unavailable_dates").insert(uniqueDays.map((day) => ({ athlete_id: user.id, day })));
  if (error) return { error: "That date is already blocked or could not be saved." };
  revalidatePath("/dashboard/athlete");
  revalidatePath("/dashboard/athlete/days-off");
  return { message: "Day off saved." };
}
export async function removeItem(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete")
    return { error: "An athlete invitation is required." };
  const kind = form.get("kind");
  if (kind !== "session" && kind !== "availability" && kind !== "day-off")
    return { error: "Invalid item type." };
  const table = kind === "session" ? "session_types" : kind === "availability" ? "weekly_availability" : "unavailable_dates";
  const ids = form.getAll("id");
  if (
    ids.length === 0 ||
    ids.some((id) => typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
  )
    return { error: "Invalid item." };
  const { data, error } = await client
    .from(table)
    .delete()
    .in("id", ids as string[])
    .eq("athlete_id", user.id)
    .select("id");
  if (error || !data || data.length !== ids.length)
    return {
      error:
        "Couldn’t remove this item. Sessions with reservation history must be kept.",
    };
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/athlete");
  revalidatePath("/dashboard/athlete/days-off");
  return { message: "Removed." };
}
