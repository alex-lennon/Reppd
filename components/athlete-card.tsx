import Link from "next/link";
import { type Athlete, money } from "@/lib/athletes";
export function AthleteCard({
  athlete,
  index = 0,
}: {
  athlete: Athlete;
  index?: number;
}) {
  return (
    <Link
      className="athlete-card"
      href={`/athletes/${athlete.slug}`}
      aria-label={`View ${athlete.name}'s profile`}
    >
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
            <span>ATHLETE / {String(index + 1).padStart(3, "0")}</span>
            <strong>{athlete.name}</strong>
          </div>
        )}
        <span className="photo-bib">
          REP / {String(index + 1).padStart(3, "0")}
        </span>
        <span className="card-arrow" aria-hidden="true">
          ↗
        </span>
      </div>
      <div className="card-meta">
        <span>{athlete.events[0]}</span>
        <span>{athlete.location}</span>
      </div>
      <h3>{athlete.name}</h3>
      <p>{athlete.headline}</p>
      <div className="card-bottom">
        <span>1-to-1 running sessions</span>
        <span>
          <strong>
            {athlete.consultations.length
              ? `From ${money(Math.min(...athlete.consultations.map((s) => s.pricePence)))}`
              : "Sessions coming soon"}
          </strong>
        </span>
      </div>
    </Link>
  );
}
