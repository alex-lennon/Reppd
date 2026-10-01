import Link from "next/link";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <article className="policy-page page-wrap">
      <p className="eyebrow">REPPD TERMS</p>
      <h1>Booking terms.</h1>
      <p className="policy-lede">
        REPPD connects runners with professional athletes for private video
        conversations.
      </p>
      <h2>Bookings and payment</h2>
      <p>
        Payment is taken by Stripe when you book. A booking is confirmed
        immediately after payment. The professional athlete may cancel or
        decline it; if they do, the buyer receives a full refund.
      </p>
      <h2>Cancellation and missed calls</h2>
      <p>
        If the buyer cancels at least 24 hours before the call, the buyer
        receives a full refund. If the buyer cancels less than 24 hours before
        the call, the buyer receives a 50% refund. If the athlete cancels or
        does not attend, contact REPPD support; once the no-show is confirmed,
        the buyer receives a full refund.
      </p>
      <p>
        If the buyer does not attend, no automatic refund is due because the
        athlete reserved that time. REPPD may review a genuine technical
        problem and, at its discretion, offer a reschedule or refund.
      </p>
      <h2>Calls and AI notes</h2>
      <p>
        Calls are private and are not recorded or transcribed. REPPD does not
        currently create AI notes from calls. If this changes, both
        participants will be asked for consent before transcription starts.
      </p>
      <h2>Respect and responsibility</h2>
      <p>
        Treat other participants respectfully. Do not use REPPD to harass,
        threaten, exploit, or request unsafe or illegal activity. Report a
        concern to{" "}
        <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.
      </p>
      <h2>Age</h2>
      <p>
        REPPD does not set a minimum age for runners or professional athletes.
        Anyone using the service is responsible for making sure they can use it
        safely and lawfully in their location.
      </p>
      <p className="policy-updated">Last updated: 1 October 2026.</p>
      <Link href="/privacy" className="text-link">
        Read the privacy notice →
      </Link>
    </article>
  );
}
