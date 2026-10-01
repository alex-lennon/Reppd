import Link from "next/link";
import { money } from "@/lib/athletes";
import { listAthletes } from "@/lib/athlete-data";
export const dynamic = "force-dynamic";
import styles from "./editorial.module.css";

export default async function Home() {
  const athletes = (await listAthletes()).slice(0, 3);
  return (
    <div className={styles.home}>
      <section className={styles.opening}>
        <div className={styles.issue}>
          <span>UK DISTANCE RUNNING</span>
        </div>
        <h1>
          BOOK TIME
          <br />
          <span>WITH AN ATHLETE.</span>
        </h1>
        <div className={styles.intro}>
          <p>
            One-to-one conversations with elite runners. Find your next step.
          </p>
          <Link className={styles.cta} href="/athletes">
            FIND YOUR ATHLETE <span>↗</span>
          </Link>
        </div>
      </section>
      <section className={styles.roster} aria-labelledby="roster-heading">
        <div className={styles.sectionLabel}>
          <h2 id="roster-heading">THE START LIST</h2>
        </div>
        <div className={styles.runners}>
          {athletes.map((a, i) => (
            <Link
              href={`/athletes/${a.slug}`}
              className={styles.runner}
              key={a.id}
            >
              <div className={styles.portrait}>
                {a.image ? (
                  <img
                    src={a.image}
                    alt={a.name}
                    style={{ objectPosition: a.imagePosition }}
                    loading={i === 0 ? "eager" : "lazy"}
                  />
                ) : (
                  <div className={styles.portraitPlaceholder} aria-hidden="true">
                    <span>ATHLETE / {String(i + 1).padStart(3, "0")}</span>
                    <strong>{a.name}</strong>
                  </div>
                )}
                <span className={styles.portraitArrow} aria-hidden="true">
                  ↗
                </span>
                <h3>
                  {a.name.split(" ")[0]}
                  <br />
                  {a.name.split(" ").slice(1).join(" ")}
                </h3>
              </div>
              <div className={styles.runnerDetails}>
                <span>{a.events[0]}</span>
                <span>
                  {a.consultations.length
                    ? `From ${money(Math.min(...a.consultations.map((s) => s.pricePence)))}`
                    : "Sessions coming soon"}{" "}
                  ↗
                </span>
              </div>
            </Link>
          ))}
        </div>
        <p className={styles.preview}>
          {athletes.length
            ? "Accepted athletes. Experience worth sharing."
            : "Our first athlete profiles are being prepared. Explore REPPD while the start list takes shape."}
        </p>
      </section>
      <section className={styles.manifesto}>
        <div className={styles.manifestoVisual} aria-hidden="true">
          <span>REPPD / 001</span>
          <strong>
            TIME
            <br />
            IS THE
            <br />
            PRODUCT.
          </strong>
          <small>BOOK A SESSION / UK</small>
        </div>
        <div className={styles.manifestoCopy}>
          <h2>
            FOR EVERY
            <br />
            <em>runner.</em>
          </h2>
          <p>
            Talk training, racing or getting started. You don’t need to be fast
            to book a call.
          </p>
          <Link href="/athletes" className="text-link">
            Browse athletes ↗
          </Link>
        </div>
      </section>
      <section id="how-it-works" className={styles.how}>
        <div className={styles.sectionLabel}>
          <h2>HOW IT WORKS</h2>
        </div>
        <div className={styles.steps}>
          {[
            [
              "01",
              "CHOOSE AN ATHLETE.",
              "Browse their profiles and session types.",
            ],
            ["02", "PICK A TIME.", "Choose a session and an available time."],
            [
              "03",
              "BOOK YOUR SESSION.",
              "Reserve a time. Your booking is confirmed immediately.",
            ],
          ].map(([n, title, copy]) => (
            <div key={n}>
              <span>{n} /</span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
          ))}
        </div>
        <p className={styles.preview}>
          Early access: payment is taken securely by Stripe when you request a
          call. Your booking is confirmed immediately; if the athlete cancels or
          declines, you receive a full refund. Your private video link appears
          in your REPPD account after payment.
        </p>
      </section>
      <section className={styles.closing}>
        <Link href="/athletes">
          FIND YOUR
          <br />
          ATHLETE. <span>↗</span>
        </Link>
      </section>
    </div>
  );
}
