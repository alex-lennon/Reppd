import Link from "next/link";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <article className="policy-page page-wrap">
      <p className="eyebrow">REPPD PRIVACY</p>
      <h1>Privacy, in plain English.</h1>
      <p className="policy-lede">
        REPPD uses the information needed to create accounts, take payments,
        arrange calls, and make the service work.
      </p>
      <h2>What we use</h2>
      <p>
        We use your name and email to identify your account and send booking
        information. Stripe processes payments. We store booking details such
        as the session, time, names, notes, payment status, and private video
        room information so your booking can work.
      </p>
      <h2>Call transcription and AI notes</h2>
      <p>
        Calls are not recorded or transcribed, and REPPD does not currently
        create AI notes from calls. If this changes, REPPD will explain the
        process and ask both participants for consent before transcription
        starts.
      </p>
      <h2>Your choices</h2>
      <p>
        You can update your name or delete your account from your dashboard.
        Some anonymised payment and booking records may need to be retained for
        accounting, fraud prevention, or legal obligations; personal data is
        removed from those records where practical. For a privacy question,
        email{" "}
        <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.
      </p>
      <p className="policy-updated">Last updated: 1 October 2026.</p>
      <Link href="/terms" className="text-link">
        Read the booking terms →
      </Link>
    </article>
  );
}
