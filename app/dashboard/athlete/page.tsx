import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { startAthleteStripeOnboarding } from "@/app/payments/actions";
import { AccountForm } from "@/components/account-form";
import { AthleteProfileEditor } from "@/components/athlete-profile-editor";
import { BookingList } from "@/components/booking-list";
import { SessionFields } from "@/components/session-fields";
import { money } from "@/lib/athletes";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import { addAvailability, addSession, removeItem } from "../actions";
import styles from "../dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Athlete workspace" };

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export default async function AthleteDashboard() {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");

  let stripeTransfersStatus: string | null = null;
  const { data: stripeAccount } = await adminClient()
    .from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status")
    .eq("athlete_id", user.id)
    .maybeSingle();
  stripeTransfersStatus = stripeAccount?.transfers_status ?? null;
  if (stripeAccount) {
    try {
      const account = await stripeClient().v2.core.accounts.retrieve(
        stripeAccount.stripe_account_id,
        { include: ["configuration.recipient"] },
      );
      stripeTransfersStatus =
        account.configuration?.recipient?.capabilities?.stripe_balance
          ?.stripe_transfers?.status ?? stripeTransfersStatus;
      if (stripeTransfersStatus !== stripeAccount.transfers_status) {
        await adminClient()
          .from("stripe_connected_accounts")
          .update({ transfers_status: stripeTransfersStatus })
          .eq("athlete_id", user.id);
      }
    } catch {
      // Keep the saved status if Stripe is temporarily unavailable.
    }
  }

  const { data: owner } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const [sessions, availability] = await Promise.all([
    client
      .from("session_types")
      .select("id,title,description,minutes,price_pence")
      .eq("athlete_id", user.id)
      .order("created_at"),
    client
      .from("weekly_availability")
      .select("id,day_of_week,start_time,end_time")
      .eq("athlete_id", user.id)
      .order("day_of_week")
      .order("start_time"),
  ]);
  if (sessions.error || availability.error)
    throw new Error("Could not load your athlete workspace. Please try again.");

  const { data: athleteBookings, error: bookingsError } = await client
    .from("bookings")
    .select(
      "price_pence,platform_fee_pence,payment_status,status,starts_at,paid_at",
    )
    .eq("athlete_id", user.id)
    .order("paid_at", { ascending: false });
  if (bookingsError)
    throw new Error("Could not load your athlete earnings. Please try again.");

  const paidBookings = (athleteBookings ?? []).filter(
    (booking) => booking.payment_status === "paid",
  );
  const earningsFor = (bookings: typeof paidBookings) =>
    bookings.reduce(
      (total, booking) =>
        total + booking.price_pence - (booking.platform_fee_pence ?? 0),
      0,
    );
  const now = new Date();
  const thisMonthBookings = paidBookings.filter((booking) => {
    if (!booking.paid_at) return false;
    const paidAt = new Date(booking.paid_at);
    return (
      paidAt.getUTCFullYear() === now.getUTCFullYear() &&
      paidAt.getUTCMonth() === now.getUTCMonth()
    );
  });
  const upcomingPaidBookings = paidBookings.filter(
    (booking) =>
      booking.status === "confirmed" && new Date(booking.starts_at) > now,
  );

  return (
    <div className={styles.page}>
      <header>
        <div>
          <p>ATHLETE WORKSPACE</p>
          <h1>{profile.full_name || "Your athlete account"}</h1>
          <p>
            Manage your athlete profile, sessions, availability, and bookings
            you host.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/dashboard" className="button light">
            Buyer dashboard
          </Link>
          <form action={signOut}>
            <button className="button light">Log out</button>
          </form>
        </div>
      </header>
      <div className={styles.grid}>
        <section className={styles.stats}>
          <div className={styles.statsHeading}>
            <div>
              <p className="eyebrow">ATHLETE EARNINGS</p>
              <h2>What you’ve made</h2>
            </div>
            <p>Paid bookings after the configured REPPD platform fee.</p>
          </div>
          <div className={styles.statGrid}>
            <div className={styles.statCard}>
              <span>Total earnings</span>
              <strong>{money(earningsFor(paidBookings))}</strong>
              <small>All paid bookings</small>
            </div>
            <div className={styles.statCard}>
              <span>This month</span>
              <strong>{money(earningsFor(thisMonthBookings))}</strong>
              <small>Paid this calendar month</small>
            </div>
            <div className={styles.statCard}>
              <span>Paid bookings</span>
              <strong>{paidBookings.length}</strong>
              <small>{upcomingPaidBookings.length} upcoming</small>
            </div>
          </div>
        </section>
        {owner && (
          <section>
            <h2>Owner tools</h2>
            <p>Review profiles and manage athlete access.</p>
            <Link href="/admin" className="button dark">
              Athlete management ↗
            </Link>
          </section>
        )}
        <AthleteProfileEditor />
        <section>
          <h2>Get paid for calls</h2>
          {stripeTransfersStatus === "active" ? (
            <p>Stripe is connected and ready to receive payments.</p>
          ) : (
            <>
              <p>
                Connect your Stripe account before publishing paid sessions.
                Stripe handles identity checks and sends your share to your bank
                account.
              </p>
              <AccountForm
                action={startAthleteStripeOnboarding}
                submit={
                  stripeTransfersStatus
                    ? "Continue Stripe setup ↗"
                    : "Connect Stripe ↗"
                }
              />
            </>
          )}
        </section>
        <BookingList perspective="athlete" />
        <section>
          <h2>Your sessions</h2>
          <p>
            Your share is sent through Stripe after a customer pays. REPPD’s
            configured platform fee is shown in the payment flow.
          </p>
          {sessions.data?.length === 0 && <p>No sessions added yet.</p>}
          {sessions.data?.map((session) => (
            <div className={styles.row} key={session.id}>
              <strong>{session.title}</strong>
              <p>
                {session.minutes} minutes · {money(session.price_pence)}
              </p>
              <AccountForm action={removeItem} submit="Remove">
                <input type="hidden" name="id" value={session.id} />
                <input type="hidden" name="kind" value="session" />
              </AccountForm>
              <details>
                <summary>Edit session</summary>
                <AccountForm action={addSession} submit="Save session">
                  <input type="hidden" name="id" value={session.id} />
                  <SessionFields session={session} />
                </AccountForm>
              </details>
            </div>
          ))}
          <h3>Add a session</h3>
          <AccountForm action={addSession} submit="Add session">
            <label>
              Session name
              <input name="title" required maxLength={80} />
            </label>
            <label>
              Description
              <textarea name="description" maxLength={500} rows={3} />
            </label>
            <label>
              Length
              <select name="minutes" defaultValue="30">
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </label>
            <label>
              Price (£)
              <input
                name="price"
                type="number"
                min="0.01"
                max="9999.99"
                step="0.01"
                required
              />
            </label>
          </AccountForm>
        </section>
        <section>
          <h2>Weekly availability</h2>
          <p>
            All times are UK time (Europe/London). These are recurring windows,
            not confirmed bookings.
          </p>
          {availability.data?.length === 0 && <p>No availability added yet.</p>}
          {availability.data?.map((window) => (
            <div className={styles.row} key={window.id}>
              <strong>{days[window.day_of_week]}</strong>
              <p>
                {window.start_time.slice(0, 5)}–{window.end_time.slice(0, 5)}
              </p>
              <AccountForm action={removeItem} submit="Remove">
                <input type="hidden" name="id" value={window.id} />
                <input type="hidden" name="kind" value="availability" />
              </AccountForm>
              <details>
                <summary>Edit time window</summary>
                <AccountForm
                  action={addAvailability}
                  submit="Save availability"
                >
                  <input type="hidden" name="id" value={window.id} />
                  <label>
                    Day
                    <select name="day" defaultValue={window.day_of_week}>
                      {days.map((day, index) => (
                        <option value={index} key={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    From
                    <input
                      type="time"
                      name="start"
                      defaultValue={window.start_time.slice(0, 5)}
                      required
                    />
                  </label>
                  <label>
                    To
                    <input
                      type="time"
                      name="end"
                      defaultValue={window.end_time.slice(0, 5)}
                      required
                    />
                  </label>
                </AccountForm>
              </details>
            </div>
          ))}
          <h3>Add a time window</h3>
          <AccountForm action={addAvailability} submit="Add availability">
            <label>
              Day
              <select name="day">
                {days.map((day, index) => (
                  <option value={index} key={day}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From
              <input type="time" name="start" required />
            </label>
            <label>
              To
              <input type="time" name="end" required />
            </label>
          </AccountForm>
        </section>
      </div>
    </div>
  );
}
