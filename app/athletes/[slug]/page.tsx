import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findAthlete } from "@/lib/athlete-data";
import { Consultations } from "@/components/consultations";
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
  return (
    <div className={`profile-page page-wrap ${styles.profile}`}>
      <div className="profile-breadcrumb">
        <Link href="/athletes">← All athletes</Link>
        <span>REPPD ATHLETE / {a.location.toUpperCase()}</span>
      </div>
      <div className="profile-grid">
        <div className="profile-main">
          <div className="profile-title">
            <div className="eyebrow">{a.events.join(" / ").toUpperCase()} · {a.location.toUpperCase()}</div>
            <h1>
              {a.name}.
            </h1>
            <p>{a.headline}</p>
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
          <section className="profile-about">
            <p>{a.bio}</p>
          </section>
          <section className="profile-achievements">
            {!!a.achievements.length && <>
              <h3>Experience behind the advice</h3>
              <ul>{a.achievements.map((x) => (
                <li key={x}>
                  <span aria-hidden="true">↗</span>
                  {x}
                </li>
              ))}</ul>
            </>}
          </section>
        </div>
        <Consultations athlete={a} />
      </div>
    </div>
  );
}
