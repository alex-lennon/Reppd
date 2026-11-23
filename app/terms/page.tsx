import Link from "next/link";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <article className="policy-page page-wrap">
      <p className="eyebrow">REPPD · TERMS</p>
      <h1>Terms of service.</h1>
      <p className="policy-lede">These terms govern your use of REPPD’s website, account, athlete listings and session-booking service. By creating an account or booking, you agree to these terms.</p>
      <p><strong>Service operator:</strong> Alexander Lennon, trading as REPPD. Contact: <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>. <strong>Business contact address:</strong> 71 to 75 Shelton Street, London, WC2H 9JQ.</p>

      <h2>1. What REPPD provides</h2>
      <p>REPPD provides an online marketplace and booking tools for one-to-one video conversations between customers and athletes. The athlete provides the conversation; REPPD coordinates the listing, booking and payment. The listing and checkout show the session provider, price, currency and duration. Stripe processes payments and athlete payouts.</p>

      <h2>2. Accounts and eligibility</h2>
      <p>You must be at least 13 to create an account. Children under 13 may not use REPPD. During account setup after registering, provide your accurate name and date of birth; your date of birth is used to apply booking-safety requirements and is not verified against identity documents. If your account birth date shows you are under 16, a parent must be with you throughout every call booked through REPPD. Give accurate information, keep your sign-in details secure, and tell us if you suspect unauthorized account access. You are responsible for activity on your account unless it resulted from our failure to take reasonable security measures.</p>

      <h2>3. Listings and bookings</h2>
      <p>A booking request is subject to the availability shown. Payment is taken through Stripe and a booking is confirmed after successful payment. The athlete may cancel or decline a booking; if they do, the customer receives a full refund. Athletes must keep their profile, experience, session description and availability accurate, and must have the rights needed to publish their profile materials.</p>

      <h2>4. Prices, fees and payouts</h2>
      <p>The amount and currency shown at checkout are the amount charged. The athlete’s share is the session price less REPPD’s 20% platform fee. Stripe may apply its own processing fees under its terms. Athletes must complete Stripe’s required verification before receiving payouts. REPPD does not hold or guarantee a payout date beyond the status provided by Stripe.</p>

      <h2>5. Cancellations and missed sessions</h2>
      <p>You may cancel for a full refund within one hour of making your booking. After that, cancellations made at least 24 hours before the session also receive a full refund. If you cancel less than 24 hours before the session, up to £10 of the amount paid is retained as cancellation compensation and paid to the athlete; REPPD takes no platform commission on this amount. The fee cannot exceed the amount you paid. If an athlete cancels or fails to attend, contact REPPD support; after confirming the no-show, you receive a full refund. A customer who does not attend is not automatically refunded because the athlete reserved that time. We may review genuine technical problems and offer a reschedule or refund.</p>
      <p>These cancellation terms do not limit any mandatory consumer rights or remedies that apply to you. Nothing in these terms excludes liability that cannot legally be excluded.</p>

      <h2>Your UK consumer rights</h2>
      <p>Services supplied by a trader must be performed with reasonable care and skill and match binding information given before purchase. Where the Consumer Rights Act 2015 applies, you may be entitled to repeat performance or a price reduction, including a refund where appropriate. Our cancellation policy does not replace these remedies.</p>
      <p>If the Consumer Contracts Regulations 2013 give you a right to cancel, you have 14 days from entering the service contract to tell us by email or another clear statement. You can write: “I cancel my booking”, with your name, booking reference and booking date. Eligible refunds are made within 14 days of being told, using the original payment method unless agreed otherwise, without a refund fee. If you expressly request performance during that period, a lawful proportionate charge may apply for service already supplied; the right is lost after full performance only where the required prior consent and acknowledgement were obtained. A specific-date leisure-service exception may apply to some bookings; we do not assume every coaching or advice call qualifies. Where statutory cancellation rights apply, they take priority over this cancellation policy.</p>
      <h2>6. Video calls and optional AI features</h2>
      <p>Calls are not audio or video recorded. Live transcription and AI takeaways are optional and start only when both participants agree. If enabled, Daily and Deepgram process live speech, and OpenAI processes the transcript to create takeaways. REPPD stores the takeaways associated with the booking, not the raw transcript. Either participant may decline these optional features and continue the call without them.</p>

      <h2>7. Appropriate use and safety</h2>
      <p>Use REPPD lawfully and respectfully. Do not harass, threaten, exploit or impersonate anyone; publish material you do not have permission to use; interfere with the service; evade payment; or request illegal or unsafe activity. Athlete conversations are informational and are not medical, mental-health, legal or financial advice. Do not rely on a session instead of qualified professional advice. You can leave a call at any time and report a concern to <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a>.</p>

      <h2>8. Content and intellectual property</h2>
      <p>You retain rights to content you provide. You give REPPD permission to host and display it as needed to operate the service, show your profile or booking, and keep the service secure. You can remove profile material through available account controls or contact us. REPPD’s software, branding and site materials are protected by applicable intellectual-property laws.</p>

      <h2>9. Suspension and availability</h2>
      <p>We may restrict or suspend an account where reasonably needed to protect users, investigate suspected misuse, comply with law or enforce these terms. Where practical, we will explain the reason and provide a way to contact us. We may change or discontinue features, but will take reasonable steps to honor confirmed bookings or refund payments for sessions we cannot provide.</p>

      <h2>10. Liability</h2>
      <p>REPPD is not responsible for an athlete’s opinions, advice or conduct during a session, but this does not remove any responsibility imposed on REPPD by law. To the extent permitted by law, REPPD is not liable for indirect loss that was not reasonably foreseeable. These terms do not exclude liability for death or personal injury caused by negligence, fraud, deliberate misconduct, or any other liability that cannot legally be limited. If you are a consumer, mandatory protections in your country continue to apply.</p>

      <h2>11. Governing law and complaints</h2>
      <p>Contact <a href="mailto:alexlennon1500@gmail.com">alexlennon1500@gmail.com</a> first if you have a complaint or need account help. These terms are governed by English law. Consumers living in Scotland or Northern Ireland may also rely on their mandatory local protections and bring proceedings in their home courts. Consumers elsewhere retain mandatory local protections and any applicable right to use their local courts. Nothing here takes away those rights.</p>

      <h2>Complaints, reviews and appeals</h2>
      <p>Send booking, payment, content or account complaints to the contact above with the booking reference and a description of the outcome you want. Do not send card numbers or passwords. You can ask for a review of a suspension, content decision or refund decision and provide relevant context. We will consider the information fairly and explain our decision, subject to legal and safeguarding restrictions. You do not have to use our complaints process before exercising legal rights. If a consumer complaint cannot be resolved, we will provide information about any alternative dispute resolution provider we are legally required to identify, and whether we are required or willing to use it.</p>
      <h2>12. Changes to these terms</h2>
      <p>We may update these terms as the service or law changes. Changes will not retrospectively reduce rights for a confirmed booking without your agreement. We will publish the current version here and update the date. If a change materially affects existing users, we will take reasonable steps to bring it to their attention.</p>

      <p className="policy-updated">Last updated: 27 October 2026.</p>
      <Link href="/privacy" className="text-link">Read the privacy notice →</Link>
    </article>
  );
}
