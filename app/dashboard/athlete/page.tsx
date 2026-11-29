import Link from "next/link";
import { redirect } from "next/navigation";
import { money } from "@/lib/athletes";
import { requireAccount } from "@/lib/account";
import styles from "../dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Athlete workspace" };

const sections = [
  ["Profile", "Edit your photo, biography and athlete details.", "profile"],
  ["Sessions", "Set your call options and prices.", "sessions"],
  ["Availability", "Choose recurring bookable times.", "availability"],
  ["Days off", "Block dates when you are unavailable.", "days-off"],
  ["Payouts", "Review earnings and manage Stripe payouts.", "payouts"],
  ["Bookings", "Review sessions booked with you.", "bookings"],
  ["Training plans", "Build plans and review runner check-ins.", "plans"],
] as const;

export default async function AthleteDashboard() {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");
  const { data: bookings, error } = await client
    .from("bookings")
    .select("price_pence,payment_status")
    .eq("athlete_id", user.id)
    .eq("payment_status", "paid");
  if (error) throw new Error("Could not load your athlete earnings.");
  const earnings = (bookings ?? []).reduce(
    (sum, booking) =>
      sum + booking.price_pence - Math.round(booking.price_pence * 0.2),
    0,
  );

  return (
    <div className={styles.workspace}>
      <header>
        <div>
          <p>ATHLETE WORKSPACE</p>
          <h1>{profile.full_name || "Your athlete account"}</h1>
          <p>Choose one area to manage at a time.</p>
        </div>
        <Link href="/settings" className="button light">
          Athlete setup
        </Link>
      </header>
      <section className={styles.stats}>
        <div className={styles.statsHeading}>
          <div>
            <p className="eyebrow">ATHLETE EARNINGS</p>
            <h2>What you’ve made</h2>
          </div>
          <p>After REPPD’s 20% platform fee.</p>
        </div>
        <div className={styles.statGrid}>
          <div className={styles.statCard}>
            <span>Net earnings</span>
            <strong>{money(earnings)}</strong>
            <small>{bookings?.length ?? 0} paid bookings</small>
          </div>
        </div>
      </section>
      <nav
        className="athlete-workspace-links"
        aria-label="Athlete workspace sections"
      >
        {sections.map(([title, detail, slug]) => (
          <Link href={`/dashboard/athlete/${slug}`} key={slug}>
            <span>
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
            <span aria-hidden="true">↗</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
