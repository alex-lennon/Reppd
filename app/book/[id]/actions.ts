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
import { adminClient } from "@/lib/supabase/admin";
import { createDailyRoom, dailyRoomUrl } from "@/lib/daily";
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
      form.get("understood") !== "yes" ||
      form.get("transcript_consent") !== "yes"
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
  await adminClient()
    .from("bookings")
    .update({ athlete_response_deadline: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString() })
    .eq("id", bookingId);
  revalidatePath("/dashboard");
  let checkoutUrl: string;
  try {
    checkoutUrl = await createCheckoutSession(String(bookingId));
  } catch (error) {
    await client.rpc("change_booking", {
      p_booking: bookingId,
      p_status: "cancelled",
    });
    return { error: "We could not open secure payment. Please try again." };
  }
  redirect(checkoutUrl);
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
  if (form.get("status") === "confirmed") {
    const { data: booking } = await client
      .from("bookings")
      .select("id,starts_at,ends_at,video_room_name,video_room_url")
      .eq("id", form.get("id"))
      .maybeSingle();
    if (booking && !booking.video_room_name && process.env.DAILY_API_KEY && process.env.DAILY_DOMAIN) {
      try {
        const room = await createDailyRoom(booking.id, booking.ends_at);
        await adminClient().from("bookings").update({
          video_room_name: room.name,
          video_room_url: room.url || dailyRoomUrl(room.name),
        }).eq("id", booking.id);
      } catch {
        return { error: "The video room could not be prepared. Please try again." };
      }
    }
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
