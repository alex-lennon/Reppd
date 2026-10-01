"use client";

import { useActionState } from "react";
import type { FormResult } from "@/app/auth/actions";

export function DeleteAccountForm({
  action,
}: {
  action: (state: FormResult, data: FormData) => Promise<FormResult>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction}>
      <label className="check-label">
        <input name="confirm" value="delete" type="checkbox" required />
        I understand that account deletion cannot be undone.
      </label>
      <button className="button outline" type="submit" disabled={pending}>
        {pending ? "Deleting…" : "Delete my account"}
      </button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
