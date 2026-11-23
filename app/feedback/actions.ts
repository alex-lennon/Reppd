"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import type { FormResult } from "@/app/auth/actions";

export async function sendGeneralFeedback(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  try {
    const message = field(form, "message", 2000);
    if (message.length < 5)
      return { error: "Add a little more detail before sending." };
    const { error } = await client
      .from("reppd_feedback")
      .insert({ user_id: user.id, message });
    if (error) return { error: "Your feedback could not be sent. Please try again." };
    revalidatePath("/admin/feedback");
    return { message: "Thanks — your feedback has been sent to REPPD." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Check your feedback and try again.",
    };
  }
}
