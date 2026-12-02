import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { accountsEnabled } from "@/lib/supabase/server";
import { deleteAccount, signOut } from "@/app/auth/actions";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { saveProfile } from "./actions";
import { AccountForm } from "@/components/account-form";
import { BookingList } from "@/components/booking-list";
import { updateRunnerCheckin } from "./athlete/plans/actions";
import styles from "./dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your account" };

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
  const isAthlete = profile.role === "athlete";
  const { data: owner } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: trainingPlans } = await client
    .from("training_plans")
    .select("id,title,duration_weeks,support_days,coach_notes")
    .eq("runner_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  const planIds = (trainingPlans ?? []).map((plan) => plan.id);
  const { data: planSessions } = planIds.length
    ? await client
        .from("training_plan_sessions")
        .select("id,plan_id,week_number,day_of_week,time_of_day,title,details,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply")
        .in("plan_id", planIds)
        .order("week_number")
        .order("day_of_week")
    : { data: [] };

  return (
    <div className={styles.page}>
      <header>
        <div>
          <p>YOUR ACCOUNT</p>
          <h1>{profile.full_name || "Your account"}</h1>
          <p>Manage your bookings and personal details.</p>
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
          </AccountForm>
        </section>
        <BookingList perspective="runner" />
        {(trainingPlans ?? []).map((plan) => (
          <section key={plan.id}>
            <h2>{plan.title}</h2>
            <p>{plan.duration_weeks} weeks · {plan.support_days} days of coach support</p>
            {plan.coach_notes && <div className={styles.row}><strong>Note from your coach</strong><p>{plan.coach_notes}</p></div>}
            {(planSessions ?? []).filter((session) => session.plan_id === plan.id).map((session) => (
              <div key={`${plan.id}-${session.week_number}-${session.day_of_week}-${session.time_of_day}`} className={styles.row}>
                <strong>Week {session.week_number} · {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][session.day_of_week]} · {session.time_of_day}</strong>
                <p>{session.title}</p>
                {session.details && <p>{session.details}</p>}
                {session.coach_reply && <p><strong>Coach reply:</strong> {session.coach_reply}</p>}
                <small>{session.status === 'planned' ? 'Planned' : session.status}</small>
                <AccountForm action={updateRunnerCheckin} submit="Save workout check-in">
                  <input type="hidden" name="session_id" value={session.id}/>
                  <label>What happened?
                    <select name="status" defaultValue={session.status === 'planned' ? 'completed' : session.status}>
                      <option value="completed">Completed</option>
                      <option value="modified">Modified</option>
                      <option value="missed">Missed</option>
                    </select>
                  </label>
                  <label>Note for your coach<textarea name="runner_note" defaultValue={session.runner_note} maxLength={1000} rows={2} placeholder="How did it feel? Anything the coach should know?"/></label>
                  <label>Distance (km)<input name="actual_distance_km" type="number" min="0" max="500" step="0.01" defaultValue={session.actual_distance_km ?? ""} placeholder="e.g. 8.5"/></label>
                  <label>Duration (minutes)<input name="actual_duration_minutes" type="number" min="1" max="1440" step="1" defaultValue={session.actual_duration_minutes ?? ""} placeholder="e.g. 42"/></label>
                  <label>Average pace<input name="actual_pace" defaultValue={session.actual_pace} placeholder="e.g. 4:30/km" maxLength={30}/></label>
                </AccountForm>
              </div>
            ))}
          </section>
        ))}
        {isAthlete && (
          <section>
            <h2>Athlete workspace</h2>
            <p>
              Manage your athlete profile, session offers, availability, and
              bookings from athletes you host.
            </p>
            <Link href="/dashboard/athlete" className="button dark">
              Open athlete workspace ↗
            </Link>
          </section>
        )}
        <section>
          <h2>Book a conversation</h2>
          <p>Choose an athlete and find a time that works for you.</p>
          <Link href="/athletes" className="button dark">
            Find an athlete ↗
          </Link>
        </section>
        <section>
          <h2>Privacy and safety</h2>
          <p>
            Calls are not recorded or transcribed, and AI notes are currently
            unavailable. Report a concern at alexlennon1500@gmail.com.
            Deleting your account removes personal data; anonymised booking and
            payment records may remain.
          </p>
          <p>
            <Link href="/privacy" className="text-link">Privacy</Link>{" "}
            <Link href="/terms" className="text-link">Terms</Link>{" "}
            <Link href="/safety" className="text-link">Safety</Link>
          </p>
          <DeleteAccountForm action={deleteAccount} />
        </section>
      </div>
    </div>
  );
}
