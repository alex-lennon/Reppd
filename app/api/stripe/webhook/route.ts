import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return new NextResponse("Webhook is not configured", { status: 400 });
  let event: Stripe.Event;
  try { event = stripeClient().webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return new NextResponse("Invalid signature", { status: 400 }); }
  const db = adminClient();
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== "paid" || !session.metadata?.booking_id) return NextResponse.json({ received: true });
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : null;
    await db.from("bookings").update({ payment_status: "paid", stripe_payment_intent_id: intent, paid_at: new Date().toISOString() }).eq("id", session.metadata.booking_id).eq("stripe_checkout_session_id", session.id);
  }
  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const bookingId = intent.metadata?.booking_id;
    if (bookingId) await db.from("bookings").update({ payment_status: "failed" }).eq("id", bookingId);
  }
  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.booking_id)
      await db.from("bookings").update({ payment_status: "failed" }).eq("id", session.metadata.booking_id).eq("stripe_checkout_session_id", session.id);
  }
  if (
    event.type === "account.updated" ||
    String(event.type).startsWith("v2.core.account")
  ) {
    const candidate = event as unknown as {
      data?: { object?: { id?: string } };
      fetchRelatedObject?: () => Promise<{
        id: string;
        configuration?: {
          recipient?: {
            capabilities?: {
              stripe_balance?: {
                stripe_transfers?: { status?: string };
              };
            };
          };
        };
      }>;
    };
    const account = candidate.fetchRelatedObject
      ? await candidate.fetchRelatedObject()
      : null;
    const id = account?.id ?? candidate.data?.object?.id;
    const status = account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
    if (id && status)
      await db.from("stripe_connected_accounts").update({ transfers_status: status, updated_at: new Date().toISOString() }).eq("stripe_account_id", id);
  }
  return NextResponse.json({ received: true });
}
