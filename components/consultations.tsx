"use client";
import Link from "next/link";
import { type Athlete, money } from "@/lib/athletes";
export function Consultations({ athlete }: { athlete: Athlete }) {
  return (
    <section className="consultation-panel profile-sessions" id="sessions">
      <h2>YOUR NEXT CONVERSATION</h2>
      {athlete.consultations.length ? athlete.consultations.map((session) => (
        <article className="profile-session" key={session.id}>
          <div className="profile-session-heading">
            <h3>{session.title}</h3>
            <strong>{money(session.pricePence)}</strong>
          </div>
          <p className="profile-session-meta">{session.minutes} MINUTES · VIDEO CALL</p>
          <p className="profile-session-description">{session.description}</p>
          <Link href={`/book/${session.id}`} className="button dark">Choose a time <span>↗</span></Link>
        </article>
      )) : <p>{athlete.name} is preparing session options. Please check back soon.</p>}
    </section>
  );
}
