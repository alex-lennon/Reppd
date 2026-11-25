"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import type { FormResult } from "@/app/auth/actions";

export async function saveAthleteBookingSmsSettings(
  _state: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete")
    return { error: "Booking text alerts are only available for athlete accounts." };

  try {
    const phoneInput = field(form, "booking_sms_phone", 40);
    const phone = phoneInput.replace(/[\s().-]/g, "");
    const enabled = form.get("booking_sms_enabled") === "on";
    if (enabled && !/^\+447\d{9}$/.test(phone))
      return { error: "Enter a valid UK mobile number, including +44, such as +447700900123." };

    const { error } = await client.from("members").update({
      booking_sms_phone: enabled ? phone : "",
      booking_sms_enabled: enabled,
      booking_sms_consented_at: enabled ? new Date().toISOString() : null,
    }).eq("id", user.id);
    if (error) return { error: "Your text alert settings could not be saved." };
    revalidatePath("/account");
    revalidatePath("/settings");
    return {
      message: enabled
        ? "Booking text alerts are on. You can turn them off here at any time."
        : "Booking text alerts are off, and your saved mobile number has been removed.",
    };
  } catch {
    return { error: "Your text alert settings could not be saved. Please try again." };
  }
}
