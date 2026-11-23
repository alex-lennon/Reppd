"use server";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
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
      headline = field(form, "headline", 160),
      ask_about = field(form, "ask_about", 1000);
    const achievements = field(form, "achievements", 2000)
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      !display_name || achievements.length > 10
    )
      return {
        error: "Enter your name and up to 10 achievements.",
      };
    const { data: existing, error: readError } = await client
      .from("athlete_profiles")
      .select("photo_path,events,gallery_paths,profile_video_path")
      .eq("athlete_id", user.id)
      .maybeSingle();
    if (readError) return { error: "Your profile could not be loaded." };
    let photo_path = existing?.photo_path || "";
    const submittedPhotoPath = field(form, "photo_path", 200);
    if (submittedPhotoPath) {
      if (!submittedPhotoPath.startsWith(`${user.id}/`))
        return { error: "Choose a photo from your account." };
      const filename = submittedPhotoPath.slice(user.id.length + 1);
      const { data: photos, error: photoError } = await client.storage
        .from("athlete-photos")
        .list(user.id, { search: filename });
      const photo = photos?.find((item) => item.name === filename);
      if (photoError || !photo)
        return { error: "Upload your profile photo before saving." };
      const extension = submittedPhotoPath.split(".").pop();
      const contentType = photo.metadata?.mimetype;
      if (
        !["jpg", "png", "webp"].includes(extension || "") ||
        typeof contentType !== "string" ||
        !["image/jpeg", "image/png", "image/webp"].includes(contentType) ||
        Number(photo.metadata?.size) > 10 * 1024 * 1024
      )
        return { error: "Choose a JPG, PNG or WebP photo." };
      photo_path = submittedPhotoPath;
    }
    let gallery_paths: string[];
    try {
      const raw = form.get("gallery_paths");
      gallery_paths = typeof raw === "string" ? JSON.parse(raw) : [];
    } catch {
      return { error: "Your profile photos could not be read." };
    }
    if (
      !Array.isArray(gallery_paths) ||
      gallery_paths.length > 5 ||
      gallery_paths.some((path) => typeof path !== "string") ||
      new Set(gallery_paths).size !== gallery_paths.length
    ) return { error: "Choose up to five different profile photos." };
    for (const path of gallery_paths) {
      const extension = path.split(".").pop();
      if (!path.startsWith(`${user.id}/`) || !["jpg", "png", "webp"].includes(extension || ""))
        return { error: "Choose profile photos uploaded to your account." };
      const filename = path.slice(user.id.length + 1);
      const { data: photos, error } = await client.storage.from("athlete-photos").list(user.id, { search: filename });
      const photo = photos?.find((item) => item.name === filename);
      if (error || !photo || !["image/jpeg", "image/png", "image/webp"].includes(String(photo.metadata?.mimetype)) || Number(photo.metadata?.size) > 10 * 1024 * 1024)
        return { error: "Upload valid JPG, PNG or WebP photos under 10 MB." };
    }
    const submittedVideoPath = field(form, "profile_video_path", 200);
    let profile_video_path = submittedVideoPath;
    if (submittedVideoPath) {
      const extension = submittedVideoPath.split(".").pop();
      if (!submittedVideoPath.startsWith(`${user.id}/`) || !["mp4", "mov"].includes(extension || ""))
        return { error: "Choose a profile video uploaded to your account." };
      const filename = submittedVideoPath.slice(user.id.length + 1);
      const { data: videos, error } = await client.storage.from("athlete-profile-videos").list(user.id, { search: filename });
      const video = videos?.find((item) => item.name === filename);
      if (error || !video || !["video/mp4", "video/quicktime"].includes(String(video.metadata?.mimetype)) || Number(video.metadata?.size) > 50 * 1024 * 1024)
        return { error: "Upload an MP4 or MOV video under 50 MB." };
      profile_video_path = submittedVideoPath;
    }
    const values = {
      display_name,
      bio,
      location,
      headline,
      events: existing?.events || [],
      achievements,
      photo_path,
      gallery_paths,
      profile_video_path,
      ask_about,
    };
    const query = existing
      ? client.from("athlete_profiles").update(values).eq("athlete_id", user.id)
      : client
          .from("athlete_profiles")
          .insert({ ...values, athlete_id: user.id });
    const { error } = await query;
    if (error) return { error: "Your profile could not be saved." };
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/athlete");
    revalidatePath("/athletes");
    revalidatePath("/[slug]", "page");
    revalidatePath("/");
    return {
      message: "Profile saved.",
    };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Check your profile details.",
    };
  }
}
export async function setAthleteProfilePublished(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete")
    return { error: "An athlete account is required." };
  const is_published = form.get("is_published") === "true";
  const { data, error } = await client
    .from("athlete_profiles")
    .update({ is_published })
    .eq("athlete_id", user.id)
    .eq("status", "approved")
    .select("slug")
    .maybeSingle();
  if (error || !data)
    return {
      error: "Only an approved profile can be published. Please refresh and try again.",
    };
  revalidatePath("/dashboard/athlete");
  revalidatePath("/account");
  revalidatePath("/athletes");
  revalidatePath(`/athletes/${data.slug}`);
  revalidatePath("/[slug]", "page");
  revalidatePath("/");
  return {
    message: is_published
      ? "Your profile is now published."
      : "Your profile has been removed from public view.",
  };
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
  revalidatePath("/dashboard/athlete");
  return {
    message: "Profile submitted.",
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
  revalidatePath("/dashboard/athlete");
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
  revalidatePath("/dashboard/athlete");
  return { message: "Date unblocked." };
}
