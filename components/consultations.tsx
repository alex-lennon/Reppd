"use client";
import { useState } from "react";
import Link from "next/link";
import { type Athlete, money } from "@/lib/athletes";
export function Consultations({ athlete }: { athlete: Athlete }) {
  const [selected, setSelected] = useState(athlete.consultations[0]?.id);
  const product = athlete.consultations.find((s) => s.id === selected)!;
  if (!product)
    return (
      <section className="consultation-panel" id="sessions">
        <h2>Sessions coming soon.</h2>
        <p>
          {athlete.name} is preparing their session options. Please check back
          soon.
        </p>
      </section>
    );
  return (
    <section className="consultation-panel" id="sessions">
      <div className="eyebrow">YOUR NEXT CONVERSATION</div>
      <h2>Learn with {athlete.name.split(" ")[0]}.</h2>
      <p className="panel-subtitle">
        One-to-one. All about your running.
      </p>
      <fieldset className="session-options">
        <legend className="sr-only">Choose a consultation</legend>
        {athlete.consultations.map((s) => (
          <label
            key={s.id}
            className={`session-option ${selected === s.id ? "selected" : ""}`}
          >
            <input
              type="radio"
              name="consultation"
              value={s.id}
              checked={selected === s.id}
              onChange={() => setSelected(s.id)}
            />
            <span className="session-content">
              <span className="session-top">
                <strong>{s.title}</strong>
                <strong>{money(s.pricePence)}</strong>
              </span>
              <span className="duration">{s.minutes} minutes · Video call</span>
              <span className="session-description">{s.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="session-detail" aria-live="polite">
        <span className="eyebrow">WHAT YOU CAN TALK ABOUT</span>
        <ul>
          {product.topics.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <div className="session-detail">
        <span className="eyebrow">WHAT YOU LEAVE WITH</span>
        <ul>
          <li>A focused conversation about the topic you choose.</li>
          <li>Practical next steps for your training or racing.</li>
        </ul>
      </div>
      <div className="booking-preview">
        <span>
          {product.minutes} min <span className="muted">/</span>{" "}
          {money(product.pricePence)}
        </span>
        <span>Choose a time</span>
      </div>
      <p className="booking-note">
        Book your confirmed reservation. Payment is taken securely by Stripe and
        fully refunded if your athlete cancels or declines.
      </p>
      <Link href={`/book/${product.id}`} className="button dark">
        View available times ↗
      </Link>
    </section>
  );
}
