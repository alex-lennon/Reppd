"use client";
import { useActionState, type ReactNode } from "react";
import type { FormResult } from "@/app/auth/actions";
export function AccountForm({
  action,
  children,
  submit = "Save",
}: {
  action: (state: FormResult, data: FormData) => Promise<FormResult>;
  children?: ReactNode;
  submit?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction}>
      <fieldset disabled={pending}>
        {children}
        <button className="button dark" type="submit">
          {pending ? "Saving…" : submit}
        </button>
      </fieldset>
      {state.error && <p role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}
