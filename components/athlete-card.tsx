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
        <img
          src={athlete.image}
          alt="Illustrative stock photograph for this fictional runner"
          style={{ objectPosition: athlete.imagePosition }}
          loading="lazy"
        />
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
      <h3>
        {athlete.name}
        <span className="demo-badge">DEMO</span>
      </h3>
      <p>{athlete.headline}</p>
      <div className="card-bottom">
        <span>1-to-1 video sessions</span>
        <span>
          From{" "}
          <strong>
            {money(Math.min(...athlete.consultations.map((s) => s.pricePence)))}
          </strong>
        </span>
      </div>
    </Link>
  );
}
