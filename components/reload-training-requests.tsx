"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function ReloadTrainingRequests() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button className="button light" type="button" disabled={pending}
    onClick={() => startTransition(() => router.refresh())}>
    {pending ? "Reloading…" : "Reload training requests"}
  </button>;
}
