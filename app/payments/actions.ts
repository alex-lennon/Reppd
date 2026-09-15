"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient, stripeCurrency, platformFee, integrationIdentifier } from "@/lib/stripe";
import type { FormResult } from "@/app/auth/actions";

function siteUrl() {
  return process.env.REPPD_SITE_URL || "http://127.0.0.1:3000";
}

export async function createCheckoutSession(bookingId: string) {
  const { user } = await requireAccount();
  const db = adminClient();
  const { data: booking, error } = await db
    .from("bookings")
    .select("id,runner_id,athlete_id,title,price_pence,starts_at,payment_status,stripe_checkout_session_id")
    .eq("id", bookingId)
    .eq("runner_id", user.id)
    .single();
  if (error || !booking) throw new Error("Reservation could not be loaded.");
  if (booking.payment_status === "paid") return `${siteUrl()}/dashboard?paid=1`;
  if (booking.stripe_checkout_session_id) {
    const existing = await stripeClient().checkout.sessions.retrieve(booking.stripe_checkout_session_id);
    if (existing.status === "open" && existing.url) return existing.url;
  }
  const { data: connected, error: connectedError } = await db
    .from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status")
    .eq("athlete_id", booking.athlete_id)
    .single();
  if (connectedError || !connected)
    throw new Error("This athlete is not ready to receive payments yet.");
  const stripe = stripeClient();
  const connectedAccount = await stripe.v2.core.accounts.retrieve(
    connected.stripe_account_id,
    { include: ["configuration.recipient"] },
  );
  const transferStatus =
    connectedAccount.configuration?.recipient?.capabilities?.stripe_balance
      ?.stripe_transfers?.status;
  if (transferStatus !== "active")
    throw new Error("This athlete is not ready to receive payments yet.");
  if (transferStatus !== connected.transfers_status)
    await db
      .from("stripe_connected_accounts")
      .update({ transfers_status: transferStatus })
      .eq("athlete_id", booking.athlete_id);
  const amount = booking.price_pence;
  const fee = platformFee(amount);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price_data: { currency: stripeCurrency(), product_data: { name: booking.title }, unit_amount: amount }, quantity: 1 }],
    customer_email: user.email ?? undefined,
    client_reference_id: booking.id,
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
    adaptive_pricing: { enabled: false },
    success_url: `${siteUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl()}/dashboard?payment=cancelled`,
    integration_identifier: integrationIdentifier(),
    payment_intent_data: {
      application_fee_amount: fee,
      transfer_data: { destination: connected.stripe_account_id },
      metadata: { booking_id: booking.id },
    },
    metadata: { booking_id: booking.id },
  });
  await db.from("bookings").update({
    stripe_checkout_session_id: session.id,
    platform_fee_pence: fee,
  }).eq("id", booking.id).eq("runner_id", user.id);
  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return session.url;
}

export async function payForBooking(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const checkoutUrl = await createCheckoutSession(String(form.get("id")));
  redirect(checkoutUrl);
}

export async function startAthleteStripeOnboarding(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Only athlete accounts can receive payments." };
  const db = adminClient();
  let { data: row } = await db.from("stripe_connected_accounts").select("stripe_account_id").eq("athlete_id", user.id).maybeSingle();
  const stripe = stripeClient();
  if (!row) {
    const account = await stripe.v2.core.accounts.create({
      display_name: profile.full_name || "REPPD athlete",
      contact_email: user.email ?? undefined,
      identity: { country: "GB" },
      dashboard: "express",
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
      defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
      include: ["configuration.recipient", "requirements"],
    });
    await db.from("stripe_connected_accounts").insert({ athlete_id: user.id, stripe_account_id: account.id });
    row = { stripe_account_id: account.id };
  }
  const link = await stripe.v2.core.accountLinks.create({
    account: row.stripe_account_id,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        configurations: ["recipient"],
        refresh_url: `${siteUrl()}/dashboard?stripe=refresh`,
        return_url: `${siteUrl()}/dashboard?stripe=complete`,
      },
    },
  });
  redirect(link.url);
}

export async function cancelPaidBooking(
  bookingId: string,
  status: "cancelled" | "declined",
) {
  const { client, user } = await requireAccount();
  const db = adminClient();
  const { data: booking } = await db.from("bookings").select("id,runner_id,athlete_id,status,payment_status,stripe_payment_intent_id").eq("id", bookingId).or(`runner_id.eq.${user.id},athlete_id.eq.${user.id}`).single();
  if (!booking || !booking.stripe_payment_intent_id || booking.payment_status !== "paid") return { error: "This payment cannot be refunded automatically." };
  await stripeClient().refunds.create({ payment_intent: booking.stripe_payment_intent_id, reverse_transfer: true, refund_application_fee: true, metadata: { booking_id: booking.id } });
  await db.from("bookings").update({ payment_status: "refunded" }).eq("id", booking.id);
  const { error } = await client.rpc("change_booking", { p_booking: booking.id, p_status: status });
  if (error) return { error: "The reservation could not be cancelled." };
  revalidatePath("/dashboard");
  return { message: status === "declined" ? "Request declined and refunded." : "Reservation cancelled and refunded." };
}
