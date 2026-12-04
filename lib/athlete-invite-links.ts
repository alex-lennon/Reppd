import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

export function athleteInviteToken(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value) ? value : null;
}

export function athleteInviteTokenForReturnPath(path: string) {
  return athleteInviteToken(path.match(/^\/athlete-invite\/([0-9a-f]{64})$/)?.[1]);
}

export function athleteInviteHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createAthleteInviteToken() {
  return randomBytes(32).toString("hex");
}

export async function findActiveAthleteInvite(token: string) {
  if (!athleteInviteToken(token)) return null;
  const { data, error } = await adminClient().from("athlete_invite_links")
    .select("invited_email,expires_at")
    .eq("token_hash", athleteInviteHash(token))
    .is("redeemed_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw error;
  return data;
}
