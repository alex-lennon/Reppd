import Link from "next/link";

export const metadata = { title: "Safety" };

export default function SafetyPage() {
  return (
    <article className="policy-page page-wrap">
      <p className="eyebrow">REPPD SAFETY</p>
      <h1>Keep the conversation safe.</h1>
      <p className="policy-lede">
        REPPD is for constructive conversations about running and performance.
      </p>
      <h2>Before the call</h2>
      <p>
        Keep communication on REPPD, use a private environment, and share only
        information you are comfortable discussing. Never share passwords,
        payment details, or your exact home address.
      </p>
      <h2>During the call</h2>
      <p>
        You can leave at any time. Calls are not recorded or transcribed, and
        AI notes are currently unavailable.
      </p>
      <h2>Report a concern</h2>
      <p>
        For inappropriate behaviour, safeguarding concerns, or urgent account
        help, email{" "}
        <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.
        Include the booking date and the names involved if it is safe to do so.
        If you are in immediate danger, contact local emergency services first.
      </p>
      <h2>Missed calls</h2>
      <p>
        If the athlete does not attend, report the no-show to support with the
        booking date so it can be reviewed for a full refund. A buyer who does
        not attend is not automatically refunded, although genuine technical
        problems can be reviewed.
      </p>
      <p className="policy-updated">Last updated: 1 October 2026.</p>
      <Link href="/terms" className="text-link">
        Read the booking terms →
      </Link>
    </article>
  );
}
