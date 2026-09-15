import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import type Stripe from "stripe";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import { money } from "@/lib/athletes";
import { ukLabel } from "@/lib/booking";
import styles from "@/app/dashboard/dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment confirmed" };

export default async function PaymentSuccess({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  if (!sessionId || !/^cs_/.test(sessionId)) notFound();

  const db = adminClient();
  const { data: booking } = await db
    .from("bookings")
    .select("id,title,starts_at,price_pence,runner_id,payment_status,stripe_checkout_session_id")
    .eq("stripe_checkout_session_id", sessionId)
    .single();
  if (!booking) notFound();

  let session: Stripe.Checkout.Session | null = null;
  try {
    session = await stripeClient().checkout.sessions.retrieve(sessionId);
  } catch {
    // The stored paid booking is sufficient if Stripe is briefly unavailable.
  }

  const stripePaid =
    session?.payment_status === "paid" &&
    session.metadata?.booking_id === booking.id;
  if (!stripePaid && booking.payment_status !== "paid") {
    return (
      <div className={styles.page}>
        <h1>Payment not completed</h1>
        <p>Your payment has not been confirmed. No money was recorded by REPPD.</p>
        <Link className="button dark" href="/dashboard">
          Back to your account
        </Link>
      </div>
    );
  }

  await db
    .from("bookings")
    .update({
      payment_status: "paid",
      stripe_payment_intent_id:
        typeof session?.payment_intent === "string" ? session.payment_intent : null,
      paid_at: new Date().toISOString(),
    })
    .eq("id", booking.id);
  revalidatePath("/dashboard");

  return (
    <div className={styles.page}>
      <section>
        <p className="eyebrow">PAYMENT CONFIRMED</p>
        <h1>You’re booked in.</h1>
        <p>
          Your payment was received securely. {booking.title} is now waiting for
          the athlete to confirm.
        </p>
        <p>
          {ukLabel(booking.starts_at)} · {money(booking.price_pence)}
        </p>
        <Link className="button dark" href="/dashboard">
          View my reservation ↗
        </Link>
      </section>
    </div>
  );
}
