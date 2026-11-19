import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findAthlete } from "@/lib/athlete-data";
import { money } from "@/lib/athletes";
import styles from "@/app/editorial.module.css";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = await findAthlete(slug);
  return {
    title: a ? `${a.name} · Athlete profile` : "Athlete not found",
    description: a?.headline,
  };
}
export default async function Profile({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const a = await findAthlete(slug);
  if (!a) notFound();
  const isDemo = a.id.startsWith("homepage-demo-");
  return (
    <div className={`profile-page page-wrap ${styles.profile}`}>
      <div className="profile-breadcrumb">
        <Link href="/">← All athletes</Link>
      </div>
      <div className="profile-grid">
        <div className="profile-main">
          <div className="profile-title">
            <h1>{a.name}.</h1>
            {a.headline.trim().toLowerCase() !== a.sport && <p>{a.headline}</p>}
          </div>
          <div className="profile-photo">
            {a.image ? (
              <img
                src={a.image}
                alt={a.name}
                style={{ objectPosition: a.imagePosition }}
              />
            ) : (
              <div className="profile-photo-placeholder" aria-hidden="true">
                <span>ATHLETE PROFILE</span>
                <strong>{a.name}</strong>
              </div>
            )}
          </div>
          {!isDemo && a.consultations.length > 0 && (
            <div className={styles.profileBookingCta}>
              <Link href={`/book/${a.consultations[0].id}`}>BOOK NOW</Link>
              <span>{money(a.consultations[0].pricePence)}</span>
            </div>
          )}
          {isDemo && (
            <p className="profile-demo-note">
              Demo placeholder · fictional listing · £80 per hour · not bookable
            </p>
          )}
          <section className="profile-about">
            <p>{a.bio}</p>
          </section>
          <section className="profile-achievements">
            {!!a.achievements.length && (
              <ul>
                {a.achievements.map((x) => (
                  <li key={x}>
                    <span aria-hidden="true">↗</span>
                    {x}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
