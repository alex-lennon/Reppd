"use client";
import { useState } from "react";
import Link from "next/link";
import { type Slot, ukDate } from "@/lib/booking";
import { money } from "@/lib/athletes";
import { AccountForm } from "./account-form";
import { reserveSession } from "@/app/book/[id]/actions";
import { LocalDateTime, LocalTime } from "./local-time";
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
          Availability is set in UK time. Selected times are shown in your
          local timezone when available. Dates are available up to 60 days
          ahead.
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
      </section>
      <section className="booking-times-panel">
        <h2>Available times</h2>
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
                <LocalTime value={s.starts_at} />
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="booking-summary-panel">
        <h2>Your reservation</h2>
        {selected ? (
          <>
            <p className="selected-time">
              <LocalDateTime value={selected} />
            </p>
            <p>
              Session price: <strong>{money(price)}</strong>
            </p>
            <p>
              Payment is taken securely by Stripe when you submit this booking.
              Your booking is confirmed immediately. The athlete can cancel or
              decline it, in which case you receive a full refund.
            </p>
            <p>Calls are not recorded or transcribed. AI notes are currently unavailable.</p>
            {signedIn ? (
              <AccountForm
                key={selected}
                action={reserveSession}
                submit="Book and pay ↗"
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
                  I understand this booking is confirmed immediately and will be
                  fully refunded if the athlete cancels or declines it.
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
