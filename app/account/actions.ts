"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import type { FormResult } from "@/app/auth/actions";

export async function saveAthleteBookingSmsSettings(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  try {
    const { client, user, profile } = await requireAccount({ allowSmsSetup: true });
    if (profile.role !== "athlete")
      return { error: "Text alerts are only available for athlete accounts." };

    const phoneInput = field(form, "booking_sms_phone", 40);
    const phone = phoneInput.replace(/[\s().-]/g, "");
    const enabled = form.get("booking_sms_enabled") === "on";
    if (!enabled)
      return { error: "Athlete accounts must have booking text alerts enabled." };
    if (phone && !/^\+[1-9]\d{7,14}$/.test(phone))
      return { error: "Enter your mobile number in international format, such as +447700900123." };
    if (enabled && !phone)
      return { error: "Enter a mobile number before turning on booking texts." };

    const { error } = await client.from("members").update({
      booking_sms_phone: phone,
      booking_sms_enabled: true,
      booking_sms_consented_at: new Date().toISOString(),
    }).eq("id", user.id);
    if (error) return { error: "Your text alert settings could not be saved." };
    revalidatePath("/account");
    return { message: enabled ? "Booking text alerts are turned on." : "Booking text alerts are turned off." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Your text alert settings could not be saved." };
  }
}
