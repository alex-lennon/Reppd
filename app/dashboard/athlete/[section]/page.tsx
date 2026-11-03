import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { startAthleteStripeOnboarding } from "@/app/payments/actions";
import { AthleteProfileEditor } from "@/components/athlete-profile-editor";
import { AccountForm } from "@/components/account-form";
import { BookingList } from "@/components/booking-list";
import { SessionFields } from "@/components/session-fields";
import { money } from "@/lib/athletes";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import {
  addAvailability,
  addSession,
  addUnavailableDate,
  removeItem,
} from "../../actions";
import styles from "../../dashboard.module.css";

export const dynamic = "force-dynamic";
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const titles: Record<string, string> = {
  profile: "Profile",
  sessions: "Sessions",
  availability: "Availability",
  "days-off": "Days off",
  payouts: "Payouts",
  bookings: "Bookings",
};

export default async function AthleteSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!titles[section]) notFound();
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");
  let content;

  if (section === "profile") {
    content = <AthleteProfileEditor />;
  } else if (section === "sessions") {
    const { data, error } = await client
      .from("session_types")
      .select("id,title,description,minutes,price_pence")
      .eq("athlete_id", user.id)
      .order("created_at");
    if (error) throw new Error("Could not load your sessions.");
    content = (
      <section className={styles.section}>
        <h2>Your sessions</h2>
        <p>Your share is the session price less REPPD’s 20% platform fee.</p>
        {data?.length === 0 && <p>No sessions added yet.</p>}
        {data?.map((session) => (
          <div className={styles.row} key={session.id}>
            <strong>{session.title}</strong>
            <p>
              {session.minutes} minutes · {money(session.price_pence)}
            </p>
            <details>
              <summary>Edit session</summary>
              <AccountForm action={addSession} submit="Save session">
                <input type="hidden" name="id" value={session.id} />
                <SessionFields session={session} />
              </AccountForm>
            </details>
            <AccountForm action={removeItem} submit="Remove">
              <input type="hidden" name="id" value={session.id} />
              <input type="hidden" name="kind" value="session" />
            </AccountForm>
          </div>
        ))}
        <h3>Add a session</h3>
        <AccountForm action={addSession} submit="Add session">
          <SessionFields />
        </AccountForm>
      </section>
    );
  } else if (section === "availability") {
    const { data, error } = await client
      .from("weekly_availability")
      .select("id,day_of_week,start_time,end_time")
      .eq("athlete_id", user.id)
      .order("day_of_week")
      .order("start_time");
    if (error) throw new Error("Could not load your availability.");
    content = (
      <section className={styles.section}>
        <h2>Weekly availability</h2>
        <p>
          All times are UK time (Europe/London). These are recurring windows,
          not confirmed bookings.
        </p>
        {data?.length === 0 && <p>No availability added yet.</p>}
        {data?.map((slot) => (
          <div className={styles.row} key={slot.id}>
            <strong>{days[slot.day_of_week]}</strong>
            <p>
              {slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)}
            </p>
            <details>
              <summary>Edit time window</summary>
              <AccountForm action={addAvailability} submit="Save availability">
                <input type="hidden" name="id" value={slot.id} />
                <label>
                  Day
                  <select name="day" defaultValue={slot.day_of_week}>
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
                    defaultValue={slot.start_time.slice(0, 5)}
                    required
                  />
                </label>
                <label>
                  To
                  <input
                    type="time"
                    name="end"
                    defaultValue={slot.end_time.slice(0, 5)}
                    required
                  />
                </label>
              </AccountForm>
            </details>
            <AccountForm action={removeItem} submit="Remove">
              <input type="hidden" name="id" value={slot.id} />
              <input type="hidden" name="kind" value="availability" />
            </AccountForm>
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
    );
  } else if (section === "days-off") {
    const { data, error } = await client
      .from("unavailable_dates")
      .select("id,day")
      .eq("athlete_id", user.id)
      .gte("day", new Date().toISOString().slice(0, 10))
      .order("day");
    if (error) throw new Error("Could not load your blocked dates.");
    content = (
      <section className={styles.section}>
        <h2>Days you’re unavailable</h2>
        <p>
          Blocked dates cannot be booked, even when they overlap your weekly
          availability.
        </p>
        {data?.length === 0 && <p>No days off saved.</p>}
        {data?.map((item) => (
          <div className={styles.row} key={item.id}>
            <strong>
              {new Date(`${item.day}T12:00:00`).toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </strong>
            <AccountForm action={removeItem} submit="Unblock date">
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="kind" value="day-off" />
            </AccountForm>
          </div>
        ))}
        <h3>Block a date</h3>
        <AccountForm action={addUnavailableDate} submit="Add day off">
          <label>
            Date
            <input
              type="date"
              name="day"
              min={new Date().toISOString().slice(0, 10)}
              required
            />
          </label>
        </AccountForm>
      </section>
    );
  } else if (section === "payouts") {
    const [accountRow, paid] = await Promise.all([
      adminClient()
        .from("stripe_connected_accounts")
        .select("stripe_account_id,transfers_status")
        .eq("athlete_id", user.id)
        .maybeSingle(),
      client
        .from("bookings")
        .select("price_pence,paid_at")
        .eq("athlete_id", user.id)
        .eq("payment_status", "paid")
        .order("paid_at", { ascending: false }),
    ]);
    let transferStatus = accountRow.data?.transfers_status ?? null;
    if (accountRow.data) {
      try {
        const stripeAccount = await stripeClient().v2.core.accounts.retrieve(
          accountRow.data.stripe_account_id,
          { include: ["configuration.recipient"] },
        );
        transferStatus =
          stripeAccount.configuration?.recipient?.capabilities?.stripe_balance
            ?.stripe_transfers?.status ?? transferStatus;
      } catch {
        /* Retain saved status when Stripe is unavailable. */
      }
    }
    const gross = (paid.data ?? []).reduce(
      (sum, booking) => sum + booking.price_pence,
      0,
    );
    const platformFee = (paid.data ?? []).reduce(
      (sum, booking) => sum + Math.round(booking.price_pence * 0.2),
      0,
    );
    const total = gross - platformFee;
    content = (
      <section className={styles.section}>
        <h2>Your earnings</h2>
        <p>Paid bookings, with REPPD’s 20% fee shown below.</p>
        <div className="athlete-payout-breakdown">
          <div>
            <span>BOOKING TOTAL</span>
            <strong>{money(gross)}</strong>
          </div>
          <div>
            <span>REPPD FEE · 20%</span>
            <strong>−{money(platformFee)}</strong>
          </div>
          <div className="athlete-payout-net">
            <span>YOUR EARNINGS</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
        <h3>Stripe payouts</h3>
        {transferStatus === "active" ? (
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
                transferStatus ? "Continue Stripe setup ↗" : "Connect Stripe ↗"
              }
            />
          </>
        )}
      </section>
    );
  } else {
    content = (
      <div className="app-panel app-booking-panel">
        <BookingList perspective="athlete" />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Link href="/settings" className="athlete-section-back">
        <span aria-hidden="true">←</span> BACK TO SETTINGS
      </Link>
      <header>
        <div>
          <p>ATHLETE WORKSPACE</p>
          <h1>{titles[section]}</h1>
        </div>
      </header>
      {content}
    </div>
  );
}
