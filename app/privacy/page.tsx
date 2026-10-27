import Link from "next/link";

export const metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <article className="policy-page page-wrap">
      <p className="eyebrow">REPPD · PRIVACY</p>
      <h1>Privacy notice.</h1>
      <p className="policy-lede">This notice explains how REPPD handles personal information when you browse the site, create an account, book or host a session, or contact us. It applies to users in the UK, European Economic Area and United States.</p>
      <p><strong>Controller:</strong> Alexander Lennon, trading as REPPD. Contact: <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>. <strong>Business contact address:</strong> 7 Elgin Road, Wallington, Greater London, SM6 8RE.</p>

      <h2>Information we use</h2>
      <p>We collect account details such as your name, email address, account role and sign-in identifiers; athlete profile details and photographs you choose to publish; session listings and availability; booking, payment and refund records; messages you send to support; and technical information such as device, browser, security and service logs.</p>
      <p>Payment card details are handled by Stripe. REPPD receives payment and payout status and related transaction identifiers, not your full card number. When you join a call, Daily processes call connection data. Calls are not audio or video recorded. Optional transcription starts only after both participants agree; Daily and Deepgram process live speech, and OpenAI processes the transcript to produce takeaways. REPPD stores the takeaways associated with the booking, not the raw transcript.</p>

      <h2>Why we use it and our legal bases</h2>
      <ul>
        <li>To create and protect accounts, display athlete profiles, arrange bookings, take payments, provide calls, handle refunds and pay athletes: performance of our contract with you.</li>
        <li>To respond to requests, prevent fraud and abuse, maintain security, and improve reliability: our legitimate interests, balanced against your rights.</li>
        <li>To meet tax, accounting, consumer-protection and other legal duties: compliance with law.</li>
        <li>To run optional call transcription and AI takeaways: your consent. Both participants must agree, and either can decline. You can withdraw consent for future processing by contacting us; this does not undo processing already completed lawfully.</li>
      </ul>

      <h2>Who receives information</h2>
      <p>We use service providers to operate REPPD, including Supabase for authentication, database and file storage; Stripe for payment processing and athlete payouts; Daily for video calls; Deepgram for optional live transcription; OpenAI for optional AI takeaways; Resend for service emails; Expo for push notifications; and Vercel for hosting. Apple or Google receives information when you choose that sign-in provider. We share the booking information needed to run a session with its athlete and customer. We may disclose information where law requires it, to protect people or REPPD, or as part of a business transfer. We do not sell personal information or use it for targeted advertising.</p>

      <h2>International processing</h2>
      <p>Our providers may process information in countries outside the UK or EEA, including the United States. Where data protection law requires safeguards for a transfer, we will use an approved transfer mechanism and supplementary measures where required. Contact us for information about the safeguards applicable to a particular transfer.</p>

      <h2>How long we keep information</h2>
      <p>We keep account and profile information while your account is active. You can request account deletion; some transaction, payment, refund, fraud-prevention and tax records may need to be kept for the period required by law or to resolve disputes. Booking takeaways are kept with the booking unless you request deletion or a legal need requires retention. Security logs are kept only as long as needed to investigate and prevent misuse. We review retention periods and delete or de-identify information when it is no longer needed.</p>

      <h2>Your choices and rights</h2>
      <p>Depending on where you live, you may ask to access, correct, delete, restrict or receive a copy of your information, object to certain processing, or withdraw consent. You can also complain to your local data-protection authority. UK users can complain to the Information Commissioner’s Office; EEA users can contact their national supervisory authority. To exercise a right, email <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>. We may need to verify your identity before responding.</p>
      <p>Where applicable U.S. state privacy laws provide additional rights, including access, correction, deletion and opt-out rights. REPPD does not sell personal information or share it for cross-context behavioral advertising. We will not discriminate against you for exercising a privacy right.</p>

      <h2>Children</h2>
      <p>REPPD accounts are for people aged 13 or older. Children under 13 must not create accounts or provide personal information. If you believe a child under 13 has provided information to REPPD, contact us so we can investigate and delete it where appropriate. Users aged 13–17 should involve a parent or guardian when deciding whether to book or host a paid session.</p>

      <h2>Automated decisions and security</h2>
      <p>We do not make decisions about you solely by automated processing that produce legal or similarly significant effects. We use reasonable technical and organizational safeguards, but no online service can guarantee absolute security.</p>

      <h2>Changes and contact</h2>
      <p>We may update this notice when REPPD’s service or legal requirements change. We will post the current version here and update the date. Questions or requests: <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.</p>
      <p className="policy-updated">Last updated: 27 October 2026.</p>
      <Link href="/terms" className="text-link">Read the terms →</Link>
    </article>
  );
}
