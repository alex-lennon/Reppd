"use server";
import { requireAccount } from "@/lib/account";
import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/auth/actions";
export async function reviewAthlete(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("review_athlete", {
    p_athlete: form.get("id"),
    p_approve: form.get("approve") === "yes",
  });
  if (error)
    return {
      error: "Could not update approval. Refresh and check owner access.",
    };
  revalidatePath("/admin");
  revalidatePath("/athletes");
  revalidatePath("/");
  return { message: "Profile review saved." };
}
export async function enableAthlete(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("enable_athlete", {
    p_member: form.get("id"),
  });
  if (error) return { error: "Could not enable athlete access." };
  revalidatePath("/admin");
  return {
    message:
      "Athlete access enabled. Their profile remains hidden until approved.",
  };
}
