import Link from "next/link";

export const metadata = {
  title: "Support",
  description: "Get help with your REPPD account, booking, or athlete call.",
};

export default function SupportPage() {
  return (
    <article className="policy-page page-wrap">
      <p className="eyebrow">REPPD SUPPORT</p>
      <h1>We can help.</h1>
      <p className="policy-lede">
        Contact us about account access, bookings, payments, athlete calls, or
        a safety concern.
      </p>
      <h2>Email support</h2>
      <p>
        Email <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.
        For booking help, include the session date and the names involved. Do
        not send your password or full payment details.
      </p>
      <h2>Account and privacy requests</h2>
      <p>
        You can start deleting your account in the app under Account settings.
        For questions about personal information or a deletion request, contact
        the same support email.
      </p>
      <nav className="policy-related-links" aria-label="Related information">
        <Link href="/privacy" className="text-link">Privacy notice →</Link>
        <Link href="/terms" className="text-link">Booking terms →</Link>
        <Link href="/safety" className="text-link">Safety →</Link>
      </nav>
    </article>
  );
}
