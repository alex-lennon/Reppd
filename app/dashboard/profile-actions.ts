"use server";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import { eventGroups } from "@/lib/athletes";
import type { FormResult } from "@/app/auth/actions";
export async function saveAthleteProfile(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete")
    return { error: "An athlete invitation is required." };
  try {
    const display_name = field(form, "display_name", 100),
      bio = field(form, "bio", 2000),
      location = field(form, "location", 100),
      headline = field(form, "headline", 160);
    const events = form
      .getAll("events")
      .filter((v): v is string => typeof v === "string");
    const achievements = field(form, "achievements", 2000)
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      !display_name ||
      events.some(
        (e) =>
          !eventGroups.slice(1).includes(e as (typeof eventGroups)[number]),
      ) ||
      achievements.length > 10
    )
      return {
        error: "Enter your name, valid events and up to 10 achievements.",
      };
    const { data: existing, error: readError } = await client
      .from("athlete_profiles")
      .select("photo_path")
      .eq("athlete_id", user.id)
      .maybeSingle();
    if (readError) return { error: "Your profile could not be loaded." };
    let photo_path = existing?.photo_path || "";
    const photo = form.get("photo");
    if (photo instanceof File && photo.size) {
      if (
        photo.size > 2 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp"].includes(photo.type)
      )
        return { error: "Choose a JPG, PNG or WebP photo smaller than 2 MB." };
      const bytes = new Uint8Array(await photo.arrayBuffer());
      const valid =
        (photo.type === "image/jpeg" &&
          bytes[0] === 255 &&
          bytes[1] === 216 &&
          bytes[2] === 255) ||
        (photo.type === "image/png" &&
          bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10") ||
        (photo.type === "image/webp" &&
          new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
          new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP");
      if (!valid) return { error: "That file is not a supported image." };
      photo_path = `${user.id}/${crypto.randomUUID()}.${photo.type === "image/jpeg" ? "jpg" : photo.type.split("/")[1]}`;
      const { error } = await client.storage
        .from("athlete-photos")
        .upload(photo_path, photo, { contentType: photo.type, upsert: false });
      if (error)
        return { error: "Your photo could not be uploaded. Please try again." };
    }
    const values = {
      display_name,
      bio,
      location,
      headline,
      events,
      achievements,
      photo_path,
    };
    const query = existing
      ? client.from("athlete_profiles").update(values).eq("athlete_id", user.id)
      : client
          .from("athlete_profiles")
          .insert({ ...values, athlete_id: user.id });
    const { error } = await query;
    if (error) return { error: "Your profile could not be saved." };
    revalidatePath("/dashboard");
    revalidatePath("/athletes");
    revalidatePath("/");
    return {
      message:
        "Draft saved. Submit your completed profile for approval when you are ready.",
    };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Check your profile details.",
    };
  }
}
export async function submitProfile(): Promise<FormResult> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("submit_athlete_profile");
  if (error)
    return {
      error:
        "Add your bio, location, events, achievements and photo before submitting.",
    };
  revalidatePath("/dashboard");
  return {
    message: "Submitted. Your profile stays hidden until REPPD approves it.",
  };
}
export async function addDayOff(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  const day = form.get("day");
  if (
    profile.role !== "athlete" ||
    typeof day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day)
  )
    return { error: "Choose a date." };
  const { error } = await client
    .from("unavailable_dates")
    .insert({ athlete_id: user.id, day });
  if (error)
    return { error: "This date is already blocked or could not be saved." };
  revalidatePath("/dashboard");
  return {
    message:
      "Date blocked. Existing reservations are unchanged; cancel them separately if needed.",
  };
}
export async function removeDayOff(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  const { error } = await client
    .from("unavailable_dates")
    .delete()
    .eq("athlete_id", user.id)
    .eq("id", form.get("id"));
  if (error) return { error: "Could not remove this blocked date." };
  revalidatePath("/dashboard");
  return { message: "Date unblocked." };
}
