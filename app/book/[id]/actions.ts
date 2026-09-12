"use server";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormResult } from "@/app/auth/actions";
export async function reserveSession(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  try {
    const session = field(form, "session"),
      start = field(form, "start"),
      notes = field(form, "notes", 1000),
      price = Number(field(form, "price"));
    if (
      !/^[0-9a-f-]{36}$/.test(session) ||
      !Number.isFinite(Date.parse(start)) ||
      !Number.isInteger(price) ||
      form.get("understood") !== "yes"
    )
      return {
        error:
          "Choose a time and confirm you understand the reservation terms.",
      };
    const { error } = await client.rpc("reserve_session", {
      p_session: session,
      p_start: start,
      p_notes: notes,
      p_expected_price: price,
    });
    if (error)
      return {
        error:
          error.code === "23P01"
            ? "You or the athlete already have a reservation at that time. Choose another."
            : error.code === "P0001"
              ? error.message
              : "We could not reserve that time. Refresh the calendar and try again.",
      };
  } catch {
    return { error: "We could not save your reservation. Please try again." };
  }
  revalidatePath("/dashboard");
  redirect("/dashboard?reserved=1");
}
export async function changeBooking(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("change_booking", {
    p_booking: form.get("id"),
    p_status: form.get("status"),
  });
  if (error)
    return {
      error: "That reservation could not be changed. Refresh and try again.",
    };
  revalidatePath("/dashboard");
  return { message: "Reservation updated." };
}
