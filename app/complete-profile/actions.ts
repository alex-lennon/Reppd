"use server";

import { redirect } from "next/navigation";
import { field } from "@/lib/account-validation";
import { requireAccount } from "@/lib/account";
import { isValidBirthDate } from "@/lib/age";
import { safeReturn } from "@/lib/booking";

export type CompleteProfileResult = { error?: string };

export async function completeProfile(
  _state: CompleteProfileResult,
  form: FormData,
): Promise<CompleteProfileResult> {
  const { client } = await requireAccount();
  let fullName: string;
  let birthDate: string;
  let next: string;
  try {
    fullName = field(form, "full_name", 100);
    birthDate = field(form, "birth_date", 10);
    next = safeReturn(form.get("next"));
  } catch {
    return { error: "Enter your name and a valid date of birth." };
  }
  if (!fullName) return { error: "Enter your name." };
  if (!isValidBirthDate(birthDate))
    return { error: "Enter a valid date of birth. You must be at least 13 to use REPPD." };

  const { error } = await client.rpc("complete_my_profile", {
    p_full_name: fullName,
    p_birth_date: birthDate,
  });
  if (error)
    return { error: "We couldn’t save your details. Please check them and try again." };
  redirect(next);
}
