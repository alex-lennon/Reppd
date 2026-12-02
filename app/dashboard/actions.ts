"use server";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import {
  field,
  sessionInput,
  availabilityInput,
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
    const values = availabilityInput(form);
    const id = form.get("id");
    const query =
      typeof id === "string" && id
        ? client
            .from("weekly_availability")
            .update(values)
            .eq("id", id)
            .eq("athlete_id", user.id)
        : client
            .from("weekly_availability")
            .insert({ ...values, athlete_id: user.id });
    const { error, data } = await query.select("id").single();
    if (error || !data)
      return {
        error: "That time overlaps an existing window, or couldn’t be saved.",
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
  const day = field(form, "day", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)))
    return { error: "Choose a valid date." };
  const { error } = await client.from("unavailable_dates").insert({ athlete_id: user.id, day });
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
  if (error || !data?.length)
    return {
      error:
        "Couldn’t remove this item. Sessions with reservation history must be kept.",
    };
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/athlete");
  revalidatePath("/dashboard/athlete/days-off");
  return { message: "Removed." };
}
