"use client";
import { useState } from "react";
import Link from "next/link";
import { type Slot, ukDate, ukTime, ukLabel } from "@/lib/booking";
import { money } from "@/lib/athletes";
import { AccountForm } from "./account-form";
import { reserveSession } from "@/app/book/[id]/actions";
export function BookingCalendar({
  slots,
  session,
  price,
  signedIn,
  initialStart,
  from,
}: {
  slots: Slot[];
  session: string;
  price: number;
  signedIn: boolean;
  initialStart: string;
  from: string;
}) {
  const days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date(from + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const validInitial =
    slots.find((s) => s.starts_at === initialStart)?.starts_at || "";
  const [day, setDay] = useState(
    validInitial
      ? ukDate(validInitial)
      : slots[0]
        ? ukDate(slots[0].starts_at)
        : from,
  );
  const [selected, setSelected] = useState(validInitial);
  const todaySlots = slots.filter((s) => ukDate(s.starts_at) === day);
  const returnPath = `/book/${session}?start=${encodeURIComponent(selected)}`;
  return (
    <div className="booking-layout">
      <section>
        <h2>Choose a day</h2>
        <p>
          All times are UK time. Reserve at least 24 hours ahead, up to 60 days
          in advance.
        </p>
        <div
          className="calendar-days"
          role="group"
          aria-label="Available dates"
        >
          {days.map((d) => (
            <button
              key={d}
              disabled={!slots.some((s) => ukDate(s.starts_at) === d)}
              aria-pressed={day === d}
              onClick={() => {
                setDay(d);
                setSelected("");
              }}
            >
              <small>
                {new Intl.DateTimeFormat("en-GB", {
                  weekday: "short",
                  timeZone: "UTC",
                }).format(new Date(d + "T12:00Z"))}
              </small>
              <strong>{d.slice(8)}</strong>
              <small>
                {new Intl.DateTimeFormat("en-GB", {
                  month: "short",
                  timeZone: "UTC",
                }).format(new Date(d + "T12:00Z"))}
              </small>
            </button>
          ))}
        </div>
        <h3>Available times</h3>
        {!slots.length ? (
          <p>
            No available times in these four weeks. Try the next dates or
            another athlete.
          </p>
        ) : (
          <div className="time-slots" role="group" aria-label="Available times">
            {todaySlots.map((s) => (
              <button
                key={s.starts_at}
                aria-pressed={selected === s.starts_at}
                onClick={() => setSelected(s.starts_at)}
              >
                {ukTime(s.starts_at)}
              </button>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2>Your reservation</h2>
        {selected ? (
          <>
            <p className="selected-time">{ukLabel(selected)}</p>
            <p>
              Session price: <strong>{money(price)}</strong>
            </p>
            <p>
              Payment is taken securely by Stripe when you submit this request.
              The athlete will still confirm the reservation, and a declined
              request is refunded automatically.
            </p>
            <p>
              This call is transcribed temporarily to create AI summary notes.
              Audio and video are not recorded or retained. Both participants
              receive the summary.
            </p>
            {signedIn ? (
              <AccountForm
                key={selected}
                action={reserveSession}
                submit="Request reservation"
              >
                <input type="hidden" name="session" value={session} />
                <input type="hidden" name="start" value={selected} />
                <input type="hidden" name="price" value={price} />
                <label>
                  What would you like to discuss? (optional)
                  <textarea name="notes" rows={4} maxLength={1000} />
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    name="understood"
                    value="yes"
                    required
                  />
                  I understand this payment is subject to athlete confirmation
                  and will be refunded if the request is declined.
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    name="transcript_consent"
                    value="yes"
                    required
                  />
                  I agree to temporary transcription for shared AI summary notes.
                </label>
              </AccountForm>
            ) : (
              <>
                <Link
                  className="button dark"
                  href={`/login?next=${encodeURIComponent(returnPath)}`}
                >
                  Log in to reserve ↗
                </Link>
                <p>
                  <Link href={`/signup?next=${encodeURIComponent(returnPath)}`}>
                    Create an account
                  </Link>{" "}
                  to continue. We’ll keep your selection, but the time is not
                  held until you submit.
                </p>
              </>
            )}
          </>
        ) : (
          <p>
            Pick a day and time to continue. You can browse availability before
            creating an account.
          </p>
        )}
      </section>
    </div>
  );
}
