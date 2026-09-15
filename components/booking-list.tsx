import { requireAccount } from "@/lib/account";
import { ukLabel } from "@/lib/booking";
import { money } from "@/lib/athletes";
import { AccountForm } from "./account-form";
import { changeBooking } from "@/app/book/[id]/actions";
import { payForBooking } from "@/app/payments/actions";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
export async function BookingList() {
  const { client, user } = await requireAccount();
  const { data: bookings, error } = await client
    .from("bookings")
    .select("*")
    .order("starts_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Your reservations could not be loaded.");
  const reconciledBookings = await Promise.all(
    (bookings || []).map(async (booking) => {
      if (
        booking.payment_status === "paid" ||
        !booking.stripe_checkout_session_id ||
        booking.athlete_id === user.id
      )
        return booking;
      try {
        const session = await stripeClient().checkout.sessions.retrieve(
          booking.stripe_checkout_session_id,
        );
        if (
          session.payment_status === "paid" &&
          session.metadata?.booking_id === booking.id
        ) {
          await adminClient()
            .from("bookings")
            .update({
              payment_status: "paid",
              stripe_payment_intent_id:
                typeof session.payment_intent === "string"
                  ? session.payment_intent
                  : null,
              paid_at: new Date().toISOString(),
            })
            .eq("id", booking.id)
            .eq("runner_id", user.id);
          return { ...booking, payment_status: "paid" };
        }
      } catch {
        // Keep the stored status if Stripe is temporarily unavailable.
      }
      return booking;
    }),
  );
  return (
    <section>
      <h2>Your reservations</h2>
      <p>
        Payments are handled securely by Stripe. Confirmed sessions include a
        private video link and temporary AI summary notes.
      </p>
      {!bookings?.length && (
        <p>
          No reservations yet. <a href="/athletes">Find your athlete ↗</a>
        </p>
      )}
      {reconciledBookings.map((b) => (
        <article className="reservation-card" key={b.id}>
          <p className="eyebrow">{b.status}</p>
          <h3>{b.title}</h3>
          <p>
            {ukLabel(b.starts_at)} · {money(b.price_pence)}
          </p>
          <p>
            {b.athlete_id === user.id
              ? `Runner: ${b.runner_name}`
              : `Athlete: ${b.athlete_name}`}
          </p>
          {b.athlete_id !== user.id && b.payment_status !== "paid" && b.status !== "cancelled" && b.status !== "declined" && (
            <AccountForm action={payForBooking} submit="Pay now ↗">
              <input type="hidden" name="id" value={b.id} />
            </AccountForm>
          )}
          {b.payment_status === "paid" && <p>Payment received.</p>}
          {b.status === "confirmed" && b.video_room_url && (
            <a href={`/video/${b.id}`}>Join private video call ↗</a>
          )}
          {b.summary_notes && (
            <div>
              <strong>AI summary</strong>
              <p style={{ whiteSpace: "pre-wrap" }}>{b.summary_notes}</p>
            </div>
          )}
          {b.notes && <p style={{ whiteSpace: "pre-wrap" }}>{b.notes}</p>}
          {b.status === "confirmed" && (
            <a href={`/bookings/${b.id}/calendar`}>Download calendar event ↗</a>
          )}
          {new Date(b.starts_at) > new Date() &&
            ["requested", "confirmed"].includes(b.status) && (
              <>
                <AccountForm action={changeBooking} submit="Cancel reservation">
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="status" value="cancelled" />
                </AccountForm>
                {b.athlete_id === user.id && b.status === "requested" && (
                  <>
                    <AccountForm action={changeBooking} submit="Confirm time">
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="status" value="confirmed" />
                    </AccountForm>
                    <AccountForm
                      action={changeBooking}
                      submit="Decline request"
                    >
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="status" value="declined" />
                    </AccountForm>
                  </>
                )}
              </>
            )}
        </article>
      ))}
    </section>
  );
}
