import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { startAthleteStripeOnboarding } from "@/app/payments/actions";
import { AthleteProfileEditor } from "@/components/athlete-profile-editor";
import { AccountForm } from "@/components/account-form";
import { BookingList } from "@/components/booking-list";
import { SessionFields } from "@/components/session-fields";
import { AvailabilitySlotPicker } from "@/components/availability-slot-picker";
import { DaysOffCalendar } from "@/components/days-off-calendar";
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
const hourlyStarts = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);
function slotsInWindow(start: string, end: string) {
  return hourlyStarts.filter((hour) => {
    const hourNumber = Number(hour.slice(0, 2));
    const slotEnd = hourNumber === 23 ? "23:59" : `${String(hourNumber + 1).padStart(2, "0")}:00`;
    return hour >= start.slice(0, 5) && slotEnd <= end.slice(0, 5);
  });
}
function formatAvailabilityTime(value: string) {
  const [hourText, minute] = value.slice(0, 5).split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "pm" : "am";
  const hour12 = hour % 12 || 12;
  return `${hour12}${minute === "00" ? "" : `:${minute}`}${suffix}`;
}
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
    type AvailabilitySlot = NonNullable<typeof data>[number];
    const slotsByDay = new Map<number, AvailabilitySlot[]>();
    for (const slot of data ?? []) {
      const slots = slotsByDay.get(slot.day_of_week) ?? [];
      slots.push(slot);
      slotsByDay.set(slot.day_of_week, slots);
    }
    const availabilityByDay = Array.from(slotsByDay, ([day_of_week, slots]) => ({
      day_of_week,
      intervals: slots.reduce<{
        start_time: string;
        end_time: string;
        slots: AvailabilitySlot[];
      }[]>((intervals, slot) => {
        const previous = intervals.at(-1);
        if (previous && previous.end_time.slice(0, 5) === slot.start_time.slice(0, 5)) {
          previous.end_time = slot.end_time;
          previous.slots.push(slot);
        } else {
          intervals.push({
            start_time: slot.start_time,
            end_time: slot.end_time,
            slots: [slot],
          });
        }
        return intervals;
      }, []),
    }));
    content = (
      <section className={styles.section}>
        <h2>Weekly availability</h2>
        <p>
          All times are UK time (Europe/London). These are recurring windows,
          not confirmed bookings.
        </p>
        {data?.length === 0 && <p>No availability added yet.</p>}
        {availabilityByDay.map((group) => (
          <div className={styles.row} key={group.day_of_week}>
            <strong>{days[group.day_of_week]}</strong>
            <div className={styles.availabilitySlots}>
              {group.intervals.map((interval) => (
                <div className={styles.availabilityWindow} key={`${interval.start_time}-${interval.end_time}`}>
                  <span>
                    {formatAvailabilityTime(interval.start_time)}–{formatAvailabilityTime(interval.end_time)}
                  </span>
                  <details>
                    <summary>Manage hours</summary>
                    {interval.slots.map((slot) => (
                      <div className={styles.availabilityWindow} key={slot.id}>
                        <span>{formatAvailabilityTime(slot.start_time)}–{formatAvailabilityTime(slot.end_time)}</span>
                        <details>
                          <summary>Edit</summary>
                          <AccountForm action={addAvailability} submit="Save availability">
                            <input type="hidden" name="id" value={slot.id} />
                            <AvailabilitySlotPicker
                              multipleDays={false}
                              defaultValues={[{ day: slot.day_of_week, hours: slotsInWindow(slot.start_time, slot.end_time) }]}
                              existingWindows={data ?? []}
                              excludeWindowId={slot.id}
                            />
                          </AccountForm>
                        </details>
                        <AccountForm action={removeItem} submit="Remove">
                          <input type="hidden" name="id" value={slot.id} />
                          <input type="hidden" name="kind" value="availability" />
                        </AccountForm>
                      </div>
                    ))}
                  </details>
                </div>
              ))}
            </div>
          </div>
        ))}
        <h3>Add availability</h3>
        <p>Select one or more days, then tap each one-hour slot you’re available for. Times use London local time.</p>
        <AccountForm action={addAvailability} submit="Add availability">
          <AvailabilitySlotPicker existingWindows={data ?? []} />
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
        <h3>Block dates</h3>
        <AccountForm action={addUnavailableDate} submit="Block selected dates">
          <DaysOffCalendar blocked={(data ?? []).map((item) => item.day.slice(0, 10))} />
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
    const total = (paid.data ?? []).reduce(
      (sum, booking) => sum + booking.price_pence - Math.round(booking.price_pence * 0.2),
      0,
    );
    content = (
      <section className={styles.section}>
        <h2>Your earnings</h2>
        <p>Your earnings from paid bookings.</p>
        <div className="athlete-payout-breakdown">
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
        <span aria-hidden="true">←</span> BACK TO ATHLETE SETUP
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
