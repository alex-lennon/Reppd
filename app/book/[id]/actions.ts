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
import { notifyBookingCancellation } from "@/lib/booking-notifications";
import { isUnder16, isValidBirthDate } from "@/lib/age";
export async function reserveSession(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  let bookingId: string | null = null;
  try {
    const session = field(form, "session"),
      start = field(form, "start"),
      question = field(form, "question", 450),
      price = Number(field(form, "price"));
    const { data: member, error: memberError } = await client
      .from("members")
      .select("date_of_birth")
      .eq("id", user.id)
      .maybeSingle();
    if (memberError || !member)
      return { error: "Your account details could not be loaded. Please refresh and try again." };
    let birthDate = member.date_of_birth;
    if (!birthDate) {
      birthDate = field(form, "birth_date", 10);
      if (!isValidBirthDate(birthDate))
        return { error: "Enter a valid birth date. You must be at least 13 to book." };
      const { error: birthDateError } = await client.rpc("set_my_birth_date", {
        p_birth_date: birthDate,
      });
      if (birthDateError)
        return { error: "Your birth date could not be saved. Please refresh and try again." };
    }
    if (!isValidBirthDate(birthDate))
      return { error: "Your account birth date is invalid. Please contact REPPD support." };
    const under16 = isUnder16(birthDate);
    const notes = question ? `Question: ${question}` : "";
    if (
      !/^[0-9a-f-]{36}$/.test(session) ||
      !Number.isFinite(Date.parse(start)) ||
      !Number.isInteger(price) ||
      form.get("understood") !== "yes" ||
      (under16 && form.get("minor_supervision_confirmed") !== "yes")
    )
      return {
        error:
          "Choose a time and accept the booking terms. If you are under 16, confirm a parent will be with you throughout the call.",
      };
    const { data, error } = await client.rpc("reserve_session", {
      p_session: session,
      p_start: start,
      p_notes: notes,
      p_expected_price: price,
      p_minor_supervision_confirmed: under16,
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
  return { bookingId: String(bookingId) };
}

export async function beginSessionCheckout(bookingId: string): Promise<void> {
  const { client, user } = await requireAccount();
  const { data: booking } = await client.from("bookings").select("id,runner_id,payment_status,price_pence").eq("id", bookingId).maybeSingle();
  if (!booking || booking.runner_id !== user.id || (booking.payment_status !== "unpaid" && booking.payment_status !== "not_required")) {
    throw new Error("This reservation is no longer available. Refresh and try again.");
  }
  if (booking.payment_status === "not_required" && booking.price_pence === 0) redirect("/dashboard?booked=free");
  let checkoutUrl: string;
  try {
    checkoutUrl = await createCheckoutSession(bookingId);
  } catch (error) {
    await client.rpc("change_booking", {
      p_booking: bookingId,
      p_status: "cancelled",
    });
    throw new Error("We could not open secure payment. Please try again.");
  }
  redirect(checkoutUrl);
}
export async function changeBooking(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  if (form.get("status") === "cancelled") {
    const { data: booking } = await client
      .from("bookings")
      .select("payment_status")
      .eq("id", form.get("id"))
      .maybeSingle();
    if (booking && ["paid", "refund_pending", "refunded", "refund_failed"].includes(booking.payment_status))
      return cancelPaidBooking(String(form.get("id")), "cancelled");
  }
  if (form.get("status") === "declined") {
    const { data: booking } = await client
      .from("bookings")
      .select("payment_status")
      .eq("id", form.get("id"))
      .maybeSingle();
    if (booking && ["paid", "refund_pending", "refunded", "refund_failed"].includes(booking.payment_status))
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
      error: error.message.includes("Payment state changed")
        ? "A payment just completed. Refresh this booking and retry so REPPD can calculate the right refund."
        : "That reservation could not be changed. Refresh and try again.",
    };
  if (form.get("status") === "cancelled" || form.get("status") === "declined") {
    const { data: changedBooking } = await adminClient()
      .from("bookings")
      .select("id,title,starts_at,ends_at,price_pence,athlete_name,runner_name,runner_id,athlete_id,refunded_amount_pence,cancellation_email_sent_at")
      .eq("id", form.get("id"))
      .single();
    if (changedBooking)
      await notifyBookingCancellation(
        changedBooking,
        String(form.get("status")) as "cancelled" | "declined",
        user.id === changedBooking.athlete_id ? "athlete" : "buyer",
      );
  }
  revalidatePath("/dashboard");
  return { message: "Reservation updated." };
}
