import Link from "next/link";
import { accountsEnabled } from "@/lib/supabase/server";
import { requireAccount } from "@/lib/account";
import { signOut } from "@/app/auth/actions";
import {
  saveProfile,
  addSession,
  addAvailability,
  removeItem,
} from "./actions";
import { AccountForm } from "@/components/account-form";
import { money } from "@/lib/athletes";
import styles from "./dashboard.module.css";
import { AthleteProfileEditor } from "@/components/athlete-profile-editor";
import { BookingList } from "@/components/booking-list";
import { SessionFields } from "@/components/session-fields";
import { startAthleteStripeOnboarding } from "@/app/payments/actions";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
export const dynamic = "force-dynamic";
export const metadata = { title: "Your account" };
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export default async function Dashboard() {
  if (!accountsEnabled())
    return (
      <div className={styles.page}>
        <h1>Accounts open soon.</h1>
        <p>
          Account setup is still in progress. You can browse the athletes in the
          meantime.
        </p>
        <Link href="/athletes" className="button light">
          Browse athletes ↗
        </Link>
      </div>
    );
  const { client, user, profile } = await requireAccount();
  const elite = profile.role === "athlete";
  let stripeTransfersStatus: string | null = null;
  if (elite) {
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
  }
  const { data: owner } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const [sessions, availability] = elite
    ? await Promise.all([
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
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  if (sessions.error || availability.error)
    throw new Error("Could not load your dashboard. Please try again.");
  return (
    <div className={styles.page}>
      <header>
        <div>
          <p>{elite ? "ATHLETE ACCOUNT" : "YOUR ACCOUNT"}</p>
          <h1>{profile.full_name || "Your account"}</h1>
        </div>
        <form action={signOut}>
          <button className="button light">Log out</button>
        </form>
      </header>
      <div className={styles.grid}>
        {owner && (
          <section>
            <h2>Owner tools</h2>
            <p>Review profiles and manage athlete access.</p>
            <Link href="/admin" className="button dark">
              Athlete management ↗
            </Link>
          </section>
        )}
        {elite && <AthleteProfileEditor />}
        {elite && (
          <section>
            <h2>Get paid for calls</h2>
            {stripeTransfersStatus === "active" ? (
              <p>Stripe is connected and ready to receive payments.</p>
            ) : (
              <>
                <p>
                  Connect your Stripe account before publishing paid sessions. Stripe
                  handles identity checks and sends your share to your bank account.
                </p>
                <AccountForm
                  action={startAthleteStripeOnboarding}
                  submit={stripeTransfersStatus ? "Continue Stripe setup ↗" : "Connect Stripe ↗"}
                />
              </>
            )}
          </section>
        )}
        <section>
          <h2>Your details</h2>
          <p>{user.email}</p>
          <AccountForm action={saveProfile}>
            <label>
              Name
              <input
                name="full_name"
                defaultValue={profile.full_name}
                required
                maxLength={100}
              />
            </label>
            {elite && (
              <label>
                About you
                <textarea
                  name="bio"
                  defaultValue={profile.bio || ""}
                  maxLength={2000}
                  rows={5}
                />
              </label>
            )}
          </AccountForm>
        </section>
        <BookingList />
        {elite && (
          <>
            <section>
              <h2>Your sessions</h2>
              <p>
                Your share is sent through Stripe after a customer pays. REPPD’s
                configured platform fee is shown in the payment flow.
              </p>
              {sessions.data?.length === 0 && <p>No sessions added yet.</p>}
              {sessions.data?.map((s) => (
                <div className={styles.row} key={s.id}>
                  <strong>{s.title}</strong>
                  <p>
                    {s.minutes} minutes · {money(s.price_pence)}
                  </p>
                  <AccountForm action={removeItem} submit="Remove">
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="kind" value="session" />
                  </AccountForm>
                  <details>
                    <summary>Edit session</summary>
                    <AccountForm action={addSession} submit="Save session">
                      <input type="hidden" name="id" value={s.id} />
                      <SessionFields session={s} />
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
                All times are UK time (Europe/London). These are recurring
                windows, not confirmed bookings.
              </p>
              {availability.data?.length === 0 && (
                <p>No availability added yet.</p>
              )}
              {availability.data?.map((w) => (
                <div className={styles.row} key={w.id}>
                  <strong>{days[w.day_of_week]}</strong>
                  <p>
                    {w.start_time.slice(0, 5)}–{w.end_time.slice(0, 5)}
                  </p>
                  <AccountForm action={removeItem} submit="Remove">
                    <input type="hidden" name="id" value={w.id} />
                    <input type="hidden" name="kind" value="availability" />
                  </AccountForm>
                  <details>
                    <summary>Edit time window</summary>
                    <AccountForm
                      action={addAvailability}
                      submit="Save availability"
                    >
                      <input type="hidden" name="id" value={w.id} />
                      <label>
                        Day
                        <select name="day" defaultValue={w.day_of_week}>
                          {days.map((d, i) => (
                            <option value={i} key={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        From
                        <input
                          type="time"
                          name="start"
                          defaultValue={w.start_time.slice(0, 5)}
                          required
                        />
                      </label>
                      <label>
                        To
                        <input
                          type="time"
                          name="end"
                          defaultValue={w.end_time.slice(0, 5)}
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
                    {days.map((d, i) => (
                      <option value={i} key={d}>
                        {d}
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
          </>
        )}
      </div>
    </div>
  );
}
