import Link from "next/link";
import { type Athlete, money } from "@/lib/athletes";

export function AthleteCard({ athlete }: { athlete: Athlete; index?: number }) {
  const isDemo = athlete.id.startsWith("homepage-demo-");
  const price = athlete.consultations.length
    ? Math.min(...athlete.consultations.map((session) => session.pricePence))
    : null;

  return (
    <Link
      className="athlete-card"
      href={`/athletes/${athlete.slug}`}
      aria-label={`View ${athlete.name}'s profile`}
    >
      <h3>{athlete.name}</h3>
      <div className="athlete-photo">
        {athlete.image ? (
          <img
            src={athlete.image}
            alt={athlete.name}
            style={{ objectPosition: athlete.imagePosition }}
            loading="lazy"
          />
        ) : (
          <div className="athlete-photo-placeholder" aria-hidden="true">
            <span>REPPD ATHLETE</span>
            <strong>{athlete.name}</strong>
          </div>
        )}
      </div>
      <p className="athlete-card-price">
        {isDemo
          ? "DEMO PROFILE · £80/HOUR"
          : price === null
            ? "COMING SOON"
            : `FROM ${money(price)}`}
      </p>
    </Link>
  );
}
