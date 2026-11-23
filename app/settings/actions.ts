"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import type { FormResult } from "@/app/auth/actions";

function photoType(file: File): { extension: string; mimeType: string } | null {
  if (file.size < 1 || file.size > 8 * 1024 * 1024) return null;
  if (file.type === "image/jpeg") return { extension: "jpg", mimeType: file.type };
  if (file.type === "image/png") return { extension: "png", mimeType: file.type };
  if (file.type === "image/webp") return { extension: "webp", mimeType: file.type };
  return null;
}

async function hasMatchingHeader(file: File, mimeType: string) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (mimeType === "image/jpeg")
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png")
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  return (
    mimeType === "image/webp" &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  );
}

export async function saveRunnerSettings(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "runner")
    return { error: "Runner settings are not available for this account." };

  try {
    const fullName = field(form, "full_name", 100);
    const ageText = field(form, "age", 3);
    const runningStats = field(form, "running_stats", 1000);
    const learningGoals = field(form, "learning_goals", 1000);
    const interests = field(form, "interests", 1000);
    const age = ageText ? Number(ageText) : null;
    if (
      !fullName ||
      (age !== null && (!Number.isInteger(age) || age < 1 || age > 120))
    )
      return { error: "Enter your name and a valid age, if you add one." };

    const { error: nameError } = await client
      .from("members")
      .update({ full_name: fullName })
      .eq("id", user.id);
    if (nameError) return { error: "Your name could not be updated." };

    const { data: existing, error: readError } = await client
      .from("runner_profiles")
      .select("photo_path")
      .eq("runner_id", user.id)
      .maybeSingle();
    if (readError)
      return {
        message:
          "Your name was saved. Running profile settings are not connected yet.",
      };

    let photoPath = existing?.photo_path ?? "";
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) {
      const type = photoType(photo);
      if (!type || !(await hasMatchingHeader(photo, type.mimeType)))
        return { error: "Choose a JPG, PNG or WebP photo under 8 MB." };
      photoPath = `${user.id}/${crypto.randomUUID()}.${type.extension}`;
      const { error: uploadError } = await client.storage
        .from("athlete-photos")
        .upload(photoPath, await photo.arrayBuffer(), {
          contentType: type.mimeType,
          upsert: false,
        });
      if (uploadError)
        return { error: "Your photo could not be uploaded. Please try again." };
    }

    const { error: profileError } = await client
      .from("runner_profiles")
      .upsert({
        runner_id: user.id,
        age,
        running_stats: runningStats,
        learning_goals: learningGoals,
        interests,
        photo_path: photoPath,
      });
    if (profileError)
      return { error: "Your runner profile could not be saved. Please try again." };

    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return { message: "Your profile settings have been saved." };
  } catch {
    return {
      error:
        "Your settings could not be saved. Check the details and try again.",
    };
  }
}

export async function changeAccountEmail(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  try {
    const { client, user } = await requireAccount({ allowSmsSetup: true });
    const email = field(form, "email", 254).toLowerCase();
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email === user.email?.toLowerCase()
    )
      return { error: "Enter a valid email address different from your current one." };

    const origin = process.env.REPPD_SITE_URL;
    if (!origin) return { error: "Email changes are temporarily unavailable." };
    const { error } = await client.auth.updateUser(
      { email },
      { emailRedirectTo: `${origin}/auth/callback` },
    );
    if (error) return { error: "We could not start the email change. Please try again." };
    return { message: "Check your inbox to confirm the new email address." };
  } catch {
    return { error: "We could not start the email change. Please try again." };
  }
}
