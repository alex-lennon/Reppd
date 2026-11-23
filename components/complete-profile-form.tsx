"use client";

import { useActionState } from "react";
import { completeProfile, type CompleteProfileResult } from "@/app/complete-profile/actions";
import { londonToday } from "@/lib/age";

export function CompleteProfileForm({
  next,
  fullName,
  birthDate,
}: {
  next: string;
  fullName: string;
  birthDate: string | null;
}) {
  const [state, action, pending] = useActionState<CompleteProfileResult, FormData>(completeProfile, {});
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next} />
      {state.error && <p role="alert" className="form-notice">{state.error}</p>}
      <label>
        Name
        <input name="full_name" autoComplete="name" maxLength={100} defaultValue={fullName} required disabled={pending} />
      </label>
      <label>
        Date of birth
        {birthDate ? (
          <>
            <input type="date" value={birthDate} disabled aria-describedby="birth-date-note" />
            <input type="hidden" name="birth_date" value={birthDate} />
            <small id="birth-date-note">Already saved on your account.</small>
          </>
        ) : (
          <>
            <input name="birth_date" type="date" autoComplete="bday" max={londonToday()} required disabled={pending} />
            <small>You must be at least 13. We use your date of birth to apply booking-safety requirements; we don’t verify it against ID.</small>
          </>
        )}
      </label>
      <button className="button dark auth-submit" disabled={pending}>
        {pending ? "SAVING…" : "SAVE & CONTINUE"}
      </button>
    </form>
  );
}
