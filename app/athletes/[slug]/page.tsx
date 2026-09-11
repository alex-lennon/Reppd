import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { athletes, getAthlete } from "@/lib/athletes";
import { Consultations } from "@/components/consultations";
export function generateStaticParams() {
  return athletes.map((a) => ({ slug: a.slug }));
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = getAthlete(slug);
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
  const a = getAthlete(slug);
  if (!a) notFound();
  return (
    <div className="profile-page page-wrap">
      <div className="profile-breadcrumb">
        <Link href="/athletes">← All athletes</Link>
        <span>DEMO ATHLETE / {a.location.toUpperCase()}</span>
      </div>
      <p className="demo-note">
        Fictional demo profile. Stock imagery and sample achievements; this
        person is not a REPPD partner.
      </p>
      <div className="profile-grid">
        <div>
          <div className="profile-title">
            <div className="eyebrow">{a.events.join(" / ").toUpperCase()}</div>
            <h1>
              {a.name.split(" ")[0]}
              <br />
              <span>{a.name.split(" ")[1]}.</span>
            </h1>
            <p>{a.headline}</p>
            <a href="#sessions" className="mobile-session-link text-link">
              Explore consultations ↓
            </a>
          </div>
          <div className="profile-photo">
            <img
              src={a.image}
              alt="Illustrative stock photo for this fictional athlete profile"
              style={{ objectPosition: a.imagePosition }}
            />
            <span>THE PERSON BEHIND THE PERFORMANCE.</span>
          </div>
          <div className="personal-bests">
            {a.bests.map((b) => (
              <div key={b.event}>
                <span className="eyebrow">{b.event} / PB</span>
                <strong>{b.time}</strong>
              </div>
            ))}
          </div>
          <section className="profile-about">
            <div className="eyebrow">IN THEIR WORDS</div>
            <h2>{a.intro}</h2>
            <p>{a.bio}</p>
          </section>
          <section className="profile-achievements">
            <h3>The experience behind the advice</h3>
            <ul>
              {a.achievements.map((x) => (
                <li key={x}>
                  <span aria-hidden="true">↗</span>
                  {x}
                </li>
              ))}
            </ul>
            <h3>Good conversations start here</h3>
            <div className="specialty-tags">
              {a.specialties.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          </section>
        </div>
        <Consultations athlete={a} />
      </div>
    </div>
  );
}
