"use client";

import { useActionState, type FormEvent } from "react";
import type { FormResult } from "@/app/auth/actions";
import { requestBookingReschedule, respondBookingReschedule } from "@/app/payments/actions";

export function RescheduleForm({ bookingId }: { bookingId: string }) {
  const [state, formAction, pending] = useActionState(requestBookingReschedule, {});
  function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const local = (form.elements.namedItem("local_start") as HTMLInputElement).value;
    const start = (form.elements.namedItem("starts_at") as HTMLInputElement);
    const date = new Date(local);
    start.value = Number.isNaN(date.getTime()) ? "" : date.toISOString();
  }
  return (
    <form action={formAction} onSubmit={submit}>
      <fieldset disabled={pending}>
        <input type="hidden" name="id" value={bookingId} />
        <label>
          Suggest a new time
          <input name="local_start" type="datetime-local" step={900} required />
        </label>
        <input type="hidden" name="starts_at" />
        <p>Enter the time in your local timezone. We’ll check it against the athlete’s UK availability before sending the request.</p>
        <button className="button light" type="submit">{pending ? "Sending…" : "Request time change"}</button>
      </fieldset>
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}

export function RescheduleResponse({
  bookingId,
  accept,
}: {
  bookingId: string;
  accept: boolean;
}) {
  const [state, formAction, pending] = useActionState(respondBookingReschedule, {} as FormResult);
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={bookingId} />
      <input type="hidden" name="accept" value={accept ? "yes" : "no"} />
      <button className="button light" type="submit" disabled={pending}>
        {pending ? "Saving…" : accept ? "Accept new time" : "Decline time change"}
      </button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}

