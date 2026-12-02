import Link from "next/link";
import styles from "./final-submission.module.css";

export const metadata = {
  title: "Final project — ENTR 5000",
  description:
    "The opportunity, work, learning, and next steps behind REPPD, a marketplace for one-to-one conversations with UK distance runners.",
};

const sections = [
  {
    id: "opportunity",
    number: "01",
    title: "The opportunity",
    paragraphs: [
      "Distance runners can find endless general training content, but a question about their own running usually needs context: their current level, race goal, schedule, and experience. One-to-one coaching can provide that context, but it often means committing to ongoing support when a runner may only want one focused conversation. At the same time, elite and experienced runners have years of practical knowledge, yet few simple ways to share it in a small, paid format.",
      "I framed REPPD around that gap: a place where a runner can find an athlete, choose a focused session, and book time directly. The first market is deliberately narrow—UK distance running—with buyers looking for credible perspective and athletes who want control over the sessions they offer. The core hypothesis is that access to the right person, at the right time, is valuable enough to pay for without requiring a long coaching commitment. REPPD’s planned platform commission is 20% of a paid session.",
    ],
  },
  {
    id: "work",
    number: "02",
    title: "The work",
    paragraphs: [
      "I built REPPD as a mobile-first marketplace, with a responsive website and a companion Expo app. Runners can browse approved athlete profiles, compare session options, choose an available time, and manage their bookings. The athlete workspace supports profile and session setup, recurring availability, bookings, and payout onboarding. I also built account creation and recovery flows, a private video-session flow, cancellation and refund handling, and calendar links. Stripe handles the payment workflow; Daily provides the private video rooms.",
      "As the project developed, I explored ways for athletes to offer more than calls. The codebase includes a training-plan setup for multiple paid plans and a separate coaching-subscription option, alongside booking rescheduling and email notifications. I used sample accounts to walk through the main journeys and revised the product in response to what was awkward in the demo: simplifying setup screens, reducing unnecessary copy, and making the mobile flow easier to follow. The deliverable is a working product prototype and the supporting code, database changes, and presentation—not just a concept deck.",
    ],
  },
  {
    id: "learning",
    number: "03",
    title: "The learning",
    paragraphs: [
      "The biggest lesson was that a marketplace is mostly about trust and dependable operations. A polished profile does not matter if a runner cannot tell what they are booking, whether the time is confirmed, how payment works, or what happens when plans change. That pushed me to think through the whole journey: athlete approval, clear session details, payment status, reminders, cancellation, refunds, and access to the call.",
      "I also learned to treat privacy as part of product design. I explored AI-generated call notes, then paused transcription and summaries until both participants can give clear consent. A feature is not ready simply because it can be built; the people using it need to understand and control it. Finally, building the mobile app alongside the website showed me how quickly extra features can make a small product feel complicated. I changed direction toward shorter screens, clearer choices, and one job per page. The project is stronger when it makes the next action obvious.",
    ],
  },
  {
    id: "next-step",
    number: "04",
    title: "The next step",
    paragraphs: [
      "I would take REPPD into a small, carefully recruited pilot with UK distance runners and a limited group of athletes. Before expanding the feature set, I would interview both sides: what runners would pay to discuss, what makes an athlete willing to offer time, and whether one-off sessions or ongoing plans fit their needs better. The pilot should test the central exchange, not just whether people like the idea.",
      "I would track profile views, booking starts, completed sessions, cancellations, repeat bookings, and athlete earnings, then pair those numbers with short follow-up interviews. I would test the full journey on mobile, including payment, time changes, refunds, and joining a private call. Training plans and subscriptions should grow only if athletes and runners show that they solve a real need. Call transcription would remain off until the consent flow is complete. The next decision is whether this focused service earns repeat use; the answer should come from real bookings and feedback, not more features added in isolation.",
    ],
  },
];

export default function FinalSubmissionPage() {
  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.hero}>
          <p className={styles.kicker}>ENTR 5000 / FINAL PROJECT</p>
          <h1>REPPD</h1>
          <p className={styles.dek}>
            A marketplace for direct conversations between everyday runners and
            elite distance athletes.
          </p>
          <p className={styles.intro}>
            This page presents the opportunity, the product I built, what I
            learned through developing it, and the next step I would take.
          </p>
          <nav className={styles.sectionNav} aria-label="Presentation sections">
            {sections.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                <span>{section.number}</span> {section.title}
              </a>
            ))}
          </nav>
        </header>

        <div className={styles.sections}>
          {sections.map((section) => (
            <section
              className={styles.section}
              id={section.id}
              key={section.id}
              aria-labelledby={`${section.id}-title`}
            >
              <div className={styles.sectionHeading}>
                <span className={styles.number}>{section.number}</span>
                <h2 id={`${section.id}-title`}>{section.title}</h2>
              </div>
              <div className={styles.copy}>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className={styles.footer}>
          <div>
            <p className={styles.kicker}>EXPLORE THE PROJECT</p>
            <p className={styles.footerTitle}>The work continues from here.</p>
          </div>
          <div className={styles.links}>
            <a href="https://www.reppd.xyz" target="_blank" rel="noreferrer">
              Visit REPPD <span aria-hidden="true">↗</span>
            </a>
            <a
              href="https://github.com/alex-lennon/Reppd/commit/f4e61979fe5dfabeb3b57a8a7cd5abc28868a337"
              target="_blank"
              rel="noreferrer"
            >
              Final ENTR 5000 commit <span aria-hidden="true">↗</span>
            </a>
            <Link href="/">Back to REPPD <span aria-hidden="true">↗</span></Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
