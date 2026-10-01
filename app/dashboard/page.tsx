import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { accountsEnabled } from "@/lib/supabase/server";
import { deleteAccount, signOut } from "@/app/auth/actions";
import { DeleteAccountForm } from "@/components/delete-account-form";
import { saveProfile } from "./actions";
import { AccountForm } from "@/components/account-form";
import { BookingList } from "@/components/booking-list";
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
