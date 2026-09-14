"use server";
import { requireAccount } from "@/lib/account";
import { field } from "@/lib/account-validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormResult } from "@/app/auth/actions";
import {
  cancelPaidBooking,
  createCheckoutSession,
} from "@/app/payments/actions";
export async function reserveSession(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  let bookingId: string | null = null;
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
    const { data, error } = await client.rpc("reserve_session", {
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
    bookingId = data;
  } catch {
    return { error: "We could not save your reservation. Please try again." };
  }
  revalidatePath("/dashboard");
  try {
    await createCheckoutSession(String(bookingId));
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      String(error.digest).startsWith("NEXT_REDIRECT")
    )
      throw error;
    await client.rpc("change_booking", {
      p_booking: bookingId,
      p_status: "cancelled",
    });
    return { error: "We could not open secure payment. Please try again." };
  }
  redirect("/dashboard?reserved=1");
}
export async function changeBooking(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  if (form.get("status") === "cancelled") {
    const { data: booking } = await client
      .from("bookings")
      .select("payment_status")
      .eq("id", form.get("id"))
      .maybeSingle();
    if (booking?.payment_status === "paid")
      return cancelPaidBooking(String(form.get("id")), "cancelled");
  }
  if (form.get("status") === "declined") {
    const { data: booking } = await client
      .from("bookings")
      .select("payment_status")
      .eq("id", form.get("id"))
      .maybeSingle();
    if (booking?.payment_status === "paid")
      return cancelPaidBooking(String(form.get("id")), "declined");
  }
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
