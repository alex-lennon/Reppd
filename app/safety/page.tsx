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
        You can leave at any time. Calls are not audio or video recorded.
        Optional transcription and AI takeaways begin only if both participants
        agree before the call.
      </p>
      <h2>Report a concern</h2>
      <p>
        For inappropriate behaviour, safeguarding concerns, or urgent account
        help, email{" "}
        <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.
        Include the booking date and the names involved if it is safe to do so.
        If you are in immediate danger, contact local emergency services first.
      </p>
      <h2>Children and safeguarding</h2>
      <p>Accounts are for people aged 13 and over. If you are 13–17, involve a parent or guardian in booking and ask them to help you decide what to share. Athletes must keep conversations professional: no sexual content, grooming, requests for secrecy, private off-platform contact, gifts in exchange for personal information or requests to meet a child alone. A parent or guardian should help supervise a younger user’s session. An athlete listing does not mean the athlete has a DBS check or safeguarding qualification.</p>
      <h2>Prohibited behaviour and content</h2>
      <p>Threats, stalking, bullying, discriminatory abuse, sexual harassment, exploitation, intimate-image abuse, child sexual abuse material, fraud, encouragement of violence and other illegal content are prohibited. Do not promote dangerous training, disordered eating, prohibited substances or self-harm. Do not record, screenshot or distribute someone’s private call or personal information without permission and a lawful basis.</p>
      <h2>How to report and what happens next</h2>
      <p>Email support with the booking reference, approximate time, what happened and any relevant non-explicit evidence. Say if a child or immediate risk is involved. Do not download or forward illegal images, particularly images involving children. Leave the call and contact police if needed; call 999 in a UK emergency, or 101 for non-emergency police assistance. Suspected online sexual grooming of a child can also be reported through the National Crime Agency’s CEOP Safety Centre.</p>
      <p>We review reports and may restrict accounts, remove content, cancel bookings or refer information to appropriate authorities where necessary and lawful. We may contact you for more information. You can also report a failure to follow this safety policy or request a review of a safety decision through the same address. We handle reports sensitively, but cannot promise absolute confidentiality where disclosure is necessary to protect someone or meet legal duties. Support is not an emergency service and is not continuously monitored.</p>
      <h2>Training advice and technical safety</h2>
      <p>Sessions provide general sporting experience, not a medical diagnosis or personalised healthcare. Stop activity that causes pain or illness and seek qualified advice where needed. Use current software and a private connection. Keep payment on REPPD and never transfer money to someone claiming it is needed to unlock a refund or payout. Report suspicious payment requests to support.</p>
      <h2>Missed calls</h2>
      <p>
        If the athlete does not attend, report the no-show to support with the
        booking date so it can be reviewed for a full refund. A buyer who does
        not attend is not automatically refunded, although genuine technical
        problems can be reviewed.
      </p>
      <p className="policy-updated">Last updated: 27 October 2026.</p>
      <Link href="/terms" className="text-link">
        Read the booking terms →
      </Link>
    </article>
  );
}
