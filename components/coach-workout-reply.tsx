"use client";

import { useActionState, useState } from "react";
import type { FormResult } from "@/app/auth/actions";

export function CoachWorkoutReply({ id, title, previousReply, action }: {
  id: string;
  title: string;
  previousReply: string;
  action: (state: FormResult, data: FormData) => Promise<FormResult>;
}) {
  const [reply, setReply] = useState(previousReply);
  const [result, submitReply, saving] = useActionState(action, {});
  const submittingChange = reply.trim() !== previousReply.trim();
  return <form action={submitReply}>
    <fieldset disabled={saving}>
      <input type="hidden" name="session_id" value={id} />
      <label>Reply to {title}
        <textarea name="coach_reply" value={reply} onChange={e => setReply(e.target.value)} maxLength={1000} rows={2} />
      </label>
      <button className="button dark" type="submit" disabled={!submittingChange}>
        {saving ? "Saving…" : "Save workout reply"}
      </button>
    </fieldset>
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </form>;
}
