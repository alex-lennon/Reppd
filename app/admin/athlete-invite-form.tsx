"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createAthleteInviteLink } from "./actions";

export function AthleteInviteForm() {
  const [state, action, pending] = useActionState(createAthleteInviteLink, {});
  const [copied, setCopied] = useState(false);
  const result = useRef<HTMLInputElement>(null);
  useEffect(() => { setCopied(false); }, [state.link]);

  async function copyLink() {
    if (!state.link) return;
    try {
      await navigator.clipboard.writeText(state.link);
      setCopied(true);
    } catch {
      result.current?.focus();
      result.current?.select();
    }
  }

  return <>
    <form action={action}>
      <fieldset disabled={pending}>
        <label>Email address
          <input name="email" required type="email" maxLength={254} autoComplete="email" />
        </label>
        <button className="button dark" type="submit">{pending ? "Creating…" : "Create invite link"}</button>
      </fieldset>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
    {!pending && state.link && <div>
      <p role="status">Link ready. Copy and send it privately. It expires in 7 days.</p>
      <label>Private invitation link
        <input ref={result} value={state.link} readOnly onFocus={event => event.currentTarget.select()} />
      </label>
      <button className="button light" type="button" onClick={copyLink}>{copied ? "Copied" : "Copy link"}</button>
    </div>}
  </>;
}
