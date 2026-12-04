"use client";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { type Slot, ukDate } from "@/lib/booking";
import { money } from "@/lib/athletes";
import { beginSessionCheckout, reserveSession } from "@/app/book/[id]/actions";
import type { FormResult } from "@/app/auth/actions";
import { LocalDateTime, LocalTime } from "./local-time";
import { BrandLogo } from "@/components/brand-logo";
import { isUnder16, londonToday } from "@/lib/age";
export function BookingCalendar({
  slots,
  session,
  price,
  signedIn,
  initialBirthDate,
  initialStart,
  from,
  offset,
  title,
  minutes,
  athleteName,
  athleteImage,
  profileHref,
}: {
  slots: Slot[];
  session: string;
  price: number;
  signedIn: boolean;
  initialBirthDate: string;
  initialStart: string;
  from: string;
  offset: number;
  title: string;
  minutes: number;
  athleteName: string;
  athleteImage: string | null;
  profileHref: string;
}) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(from + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const weekLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", timeZone: "UTC",
  }).formatRange(new Date(days[0] + "T12:00Z"), new Date(days[6] + "T12:00Z"));
  const validInitial =
    slots.find((s) => s.starts_at === initialStart)?.starts_at || "";
  const [day, setDay] = useState(
    validInitial
      ? ukDate(validInitial)
      : "",
  );
  const [selected, setSelected] = useState(validInitial);
  const [step, setStep] = useState<"choose" | "review">("choose");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [minorSupervisionConfirmed, setMinorSupervisionConfirmed] = useState(false);
  const [birthDate, setBirthDate] = useState(initialBirthDate);
  const [clip, setClip] = useState<File | null>(null);
  const [clipError, setClipError] = useState("");
  const [clipPreview, setClipPreview] = useState("");
  const under16 = isUnder16(birthDate);
  const clipInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!clip) { setClipPreview(""); return; }
    const url = URL.createObjectURL(clip);
    setClipPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [clip]);
  const todaySlots = slots.filter((s) => ukDate(s.starts_at) === day);
  const returnPath = `/book/${session}?start=${encodeURIComponent(selected)}`;
  return <>
    <div className="booking-flow-heading">
      <div className="booking-app-top">
        <Link href={profileHref}>← PROFILE</Link>
        <BrandLogo className="booking-wordmark logo-wordmark" />
      </div>
      <div className="booking-athlete-summary">
        {athleteImage && <img src={athleteImage} alt="" />}
        <div><strong>{athleteName}</strong><span>{title}</span><small>{minutes} MINUTES · {money(price)}</small>{step === "review" && selected && <small className="booking-selected-summary"><LocalDateTime value={selected} /></small>}</div>
      </div>
    </div>
    {step === "choose" ? (
    <div className="booking-layout booking-choose">
      <section className="booking-date-panel">
        <h2>Select a day</h2>
        <p className="booking-week-label">{weekLabel}</p>
        <nav className="calendar-week-nav" aria-label="Booking weeks">
          {offset > 0 ? <Link href={`/book/${session}?offset=${offset - 7}`}>← Previous week</Link> : <span aria-disabled="true">← Previous week</span>}
          {offset < 49 ? <Link href={`/book/${session}?offset=${offset + 7}`}>Next week →</Link> : <span aria-disabled="true">Next week →</span>}
        </nav>
        <div className="calendar-days" role="group" aria-label="Calendar dates">
          {days.map((d) => (
            <button key={d} disabled={!slots.some((s) => ukDate(s.starts_at) === d)} aria-pressed={day === d} aria-label={new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d + "T12:00Z"))} onClick={() => { if (d !== day) { setDay(d); setSelected(""); } }}>
              <small>{new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(d + "T12:00Z")).toUpperCase()}</small>
              <strong>{d.slice(8)}</strong>
            </button>
          ))}
        </div>
      </section>
      <section className="booking-times-panel">
        {day && <><div className="booking-section-kicker">AVAILABLE TIMES · {new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day + "T12:00Z")).toUpperCase()}</div><h2>AVAILABLE TIMES</h2></>}
        {!slots.length ? <div className="booking-empty-notice"><strong>NO TIMES AVAILABLE</strong><p>Try another week or athlete.</p></div> : !day ? (
          <div className="booking-empty-notice"><strong>CHOOSE A DAY</strong><p>Available days are highlighted.</p></div>
        ) : todaySlots.length ? (
          <div className="time-slots" role="group" aria-label="Available times">
            {todaySlots.map((s) => <button key={s.starts_at} aria-pressed={selected === s.starts_at} onClick={() => setSelected(s.starts_at)}><LocalTime value={s.starts_at} /></button>)}
          </div>
        ) : <div className="booking-empty-notice"><strong>NO TIMES AVAILABLE</strong><p>Choose another day to see available times.</p></div>}
        {slots.length > 0 && <p className="booking-time-note">Calendar dates use London time. Slots show your device’s local time.</p>}
        <button className="booking-primary-action" type="button" disabled={!selected} onClick={() => setStep("review")}>REVIEW SESSION</button>
      </section>
    </div>
  ) : (
    <div className="booking-layout booking-review">
      <section className="booking-confirm-panel">
        {signedIn ? (
          <BookingReviewForm key={selected} clip={clip} price={price}>
            <input type="hidden" name="session" value={session} />
            <input type="hidden" name="start" value={selected} />
            <input type="hidden" name="price" value={price} />
            <label>WHAT WOULD YOU LIKE TO ASK? (OPTIONAL)<textarea name="question" rows={4} maxLength={450} placeholder="The question you most want answered" /></label>
            {!initialBirthDate && <label className="booking-birth-date">DATE OF BIRTH<input type="date" name="birth_date" max={londonToday()} value={birthDate} onChange={(event) => { setBirthDate(event.currentTarget.value); setMinorSupervisionConfirmed(false); }} required /><small>We use this to show the right call-safety information.</small></label>}
            {under16 && <div className="booking-safety-notice" role="note"><strong>YOU’RE UNDER 16</strong><p>A parent must be with you for the entire call.</p></div>}
            <div className="booking-clip-field">
              {/* Clips upload directly after reservation; omit a form name so video bytes never enter the booking Server Action. */}
              <div className="booking-clip-heading"><strong>ADD A RACE OR TRAINING CLIP <span>OPTIONAL</span></strong><p>Share a short video to help your athlete prepare.</p></div>
              <label className="booking-clip-upload"><input ref={clipInput} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" aria-label="Choose a race or training clip" onChange={(event) => { const file = event.currentTarget.files?.[0] ?? null; setClipError(""); if (!file) { setClip(null); return; } if (!["video/mp4", "video/quicktime"].includes(file.type.toLowerCase()) || !/\.(mp4|mov)$/i.test(file.name)) { event.currentTarget.value = ""; setClip(null); setClipError("Choose an MP4 or MOV video."); return; } if (file.size > 50 * 1024 * 1024) { event.currentTarget.value = ""; setClip(null); setClipError("Choose a video under 50 MB."); return; } setClip(file); }} /><span className="booking-clip-button">CHOOSE VIDEO</span><span className="booking-clip-filename">{clip?.name || "No video selected"}</span></label>
              {clip && clipPreview && <div className="booking-clip-preview"><video src={clipPreview} controls playsInline aria-label="Preview of your selected training clip" onLoadedMetadata={(event) => { if (event.currentTarget.duration > 60) { if (clipInput.current) clipInput.current.value = ""; setClip(null); setClipError("Choose a video that is 60 seconds or shorter."); } }} /><button type="button" onClick={() => { if (clipInput.current) clipInput.current.value = ""; setClip(null); setClipError(""); }}>REMOVE CLIP</button></div>}
              {clipError && <p className="booking-clip-error" role="alert">{clipError}</p>}
              <small>MP4 or MOV · up to 60 seconds and 50 MB · only you and your athlete can view it.</small>
            </div>
            <label className="check-label"><input type="checkbox" name="understood" value="yes" required checked={termsAccepted} onChange={(event) => setTermsAccepted(event.currentTarget.checked)} /><span>I accept the REPPD booking terms and understand that my booking is confirmed immediately. AI meeting notes are optional and will only be created if both people agree before the call.</span></label>
            {under16 && <label className="check-label booking-parent-confirm"><input type="checkbox" name="minor_supervision_confirmed" value="yes" required checked={minorSupervisionConfirmed} onChange={(event) => setMinorSupervisionConfirmed(event.currentTarget.checked)} /><span>I understand and confirm that a parent will be with me throughout the call.</span></label>}
            <p className="booking-payment-note">{price === 0 ? "This session is free. No payment will be taken." : "Payment is taken securely by Stripe. If the athlete cancels or declines, you’ll receive a full refund."}</p>
            <p className="booking-policy-links"><Link href="/terms">READ BOOKING TERMS ↗</Link> · <Link href="/privacy">READ PRIVACY NOTICE ↗</Link></p>
            <button className="booking-secondary-action" type="button" onClick={() => { setTermsAccepted(false); setMinorSupervisionConfirmed(false); setStep("choose"); }}>← CHANGE TIME</button>
          </BookingReviewForm>
        ) : (
          <>
            <p>You’ll need a REPPD account to reserve this session.</p>
            <Link className="booking-primary-action booking-login-action" href={`/login?next=${encodeURIComponent(returnPath)}`}>LOG IN TO RESERVE ↗</Link>
            <p><Link href={`/signup?next=${encodeURIComponent(returnPath)}`}>CREATE AN ACCOUNT</Link></p>
            <button className="booking-secondary-action" type="button" onClick={() => setStep("choose")}>← CHANGE TIME</button>
          </>
        )}
      </section>
    </div>
    )}
  </>;
}

function BookingReviewForm({ children, clip, price }: { children: ReactNode; clip: File | null; price: number }) {
  const [state, formAction, pending] = useActionState(reserveSession, {} as FormResult);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  async function continueWithoutClip() {
    if (!state.bookingId) return;
    setUploading(true);
    try { await beginSessionCheckout(state.bookingId); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "We could not continue to payment."); setUploading(false); }
  }
  useEffect(() => {
    if (!state.bookingId || started.current) return;
    const bookingId = state.bookingId;
    started.current = true;
    void (async () => {
      setUploading(true);
      try {
        if (clip) {
          const client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
          const { data: { user }, error: authError } = await client.auth.getUser();
          if (authError || !user) throw new Error("Sign in again before adding your clip.");
          const extension = clip.name.toLowerCase().endsWith(".mov") ? "mov" : "mp4";
          const path = `${user.id}/${bookingId}/${crypto.randomUUID()}.${extension}`;
          const { error: uploadError } = await client.storage.from("runner-clips").upload(path, clip, { contentType: clip.type, upsert: false });
          if (uploadError) throw new Error("Your clip could not be uploaded. Please try again or remove it.");
          const { error: attachError } = await client.from("bookings").update({ runner_clip_path: path }).eq("id", bookingId).select("id").single();
          if (attachError) { await client.storage.from("runner-clips").remove([path]); throw new Error("Your clip could not be attached to this session."); }
        }
        await beginSessionCheckout(bookingId);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "We could not continue to payment.");
      } finally { setUploading(false); }
    })();
  }, [state.bookingId, clip]);
  return <form action={formAction}><fieldset disabled={pending || uploading}>{children}{!state.bookingId && <button className="button dark" type="submit">{pending ? "RESERVING…" : uploading ? "UPLOADING CLIP…" : "CONTINUE TO PAYMENT"}</button>}{state.bookingId && error && <button className="button dark" type="button" onClick={continueWithoutClip}>CONTINUE WITHOUT CLIP</button>}</fieldset>{(state.error || error) && <p role="alert">{error || state.error}</p>}</form>;
}
