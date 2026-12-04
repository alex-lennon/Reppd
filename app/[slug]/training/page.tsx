import Link from "next/link";
import styles from "./training-offer.module.css";
import { notFound } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { findAthlete } from "@/lib/athlete-data";
import { money } from "@/lib/athletes";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { getTrainingOffers } from "@/lib/training-offers";
import { requestTrainingPlan } from "@/app/training-plans/request-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request training" };

export default async function RequestTrainingPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ offer?: string }>;
}) {
  const [{ slug }, { offer: offerKey }] = await Promise.all([params, searchParams]);
  const athlete = await findAthlete(slug);
  if (!athlete) notFound();
  const offer = (await getTrainingOffers(athlete.id)).find(item => item.key === offerKey);
  if (!offer) notFound();
  const client = accountsEnabled() ? await accountClient() : null;
  const user = client ? (await client.auth.getUser()).data.user : null;
  const { data: pending } = client && user
    ? await client.from("training_plan_requests").select("id").eq("runner_id", user.id)
      .eq("athlete_id", athlete.id).eq("offer_key", offer.key).eq("status", "pending").maybeSingle()
    : { data: null };
  const back = `/${encodeURIComponent(athlete.slug)}/training?${new URLSearchParams({ offer: offer.key })}`;
  const login = `/login?next=${encodeURIComponent(back)}`;
  return <section className="app-page">
    <header className="app-page-heading">
      <p className="app-eyebrow">{athlete.name}</p>
      <h1>{offer.name}</h1>
    </header>
    <div className={`app-panel ${styles.request}`}>
      <p className={styles.offerPrice}>
        <strong>{money(offer.pricePence)}</strong>
        <span>{offer.weeks === null ? "per month" : `${offer.weeks} ${offer.weeks === 1 ? "week" : "weeks"}`}</span>
      </p>
      {pending ? <div className={styles.pending}>
        <p>Awaiting coach response</p>
        <Link className="button dark" href="/training-plans#training-requests">View request</Link>
      </div> : user ? <AccountForm action={requestTrainingPlan} submit="Send request">
        <input type="hidden" name="athlete_slug" value={athlete.slug} />
        <input type="hidden" name="offer_key" value={offer.key} />
        <label>What are you training for? <textarea name="runner_note" maxLength={500} rows={2} placeholder="Optional" /></label>
      </AccountForm> : <Link className="button dark" href={login}>Log in to request</Link>}
      {!pending && <p>No payment is taken when you send a request.</p>}
    </div>
    <div className={`app-panel ${styles.about}`}>
      {offer.weeks === null ? <>
        <h2>What’s included</h2>
        <p>Get a personalised plan, log workouts and read your coach’s feedback in Training Plans. Agree how often you’ll get feedback and check-ins with your coach.</p>
      </> : <>
        <h2>What’s included</h2>
        <p>A personalised training block for your goal. View approved workouts, log sessions and read replies from your coach in Training Plans.</p>
        <details>
          <summary>Sample week</summary>
          <p>Illustrative only. Your coach will tailor your workouts and schedule.</p>
          <ul>
            <li>Monday: easy run</li>
            <li>Wednesday: quality session</li>
            <li>Friday: recovery or rest</li>
            <li>Sunday: long run</li>
          </ul>
        </details>
      </>}
      <h2>What happens next?</h2>
      <p>Your coach can accept or decline. Follow the response or cancel a pending request in <Link href="/training-plans">Training Plans</Link>.</p>
      <p><Link href={`/${encodeURIComponent(athlete.slug)}`}>Back to profile</Link></p>
    </div>
  </section>;
}
