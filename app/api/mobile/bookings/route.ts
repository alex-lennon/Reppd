import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { isValidBirthDate } from "@/lib/age";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const user = await mobileUser(request);
  if (!user) return json({ error: "Sign in again to continue." }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Send a valid JSON reservation." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return json({ error: "Send a valid reservation." }, 400);
  const input = body as Record<string, unknown>;
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const { sessionId, startsAt, notes, expectedPricePence, requestKey, birthDate } = input;
  if (
    typeof sessionId !== "string" || !uuid.test(sessionId) ||
    typeof requestKey !== "string" || !uuid.test(requestKey) ||
    typeof startsAt !== "string" || !Number.isFinite(Date.parse(startsAt)) ||
    typeof notes !== "string" || notes.length > 1000 ||
    !Number.isSafeInteger(expectedPricePence) || Number(expectedPricePence) < 0 ||
    input.termsAccepted !== true || typeof input.minorSupervisionConfirmed !== "boolean" || !token ||
    (birthDate !== undefined && (typeof birthDate !== "string" || !isValidBirthDate(birthDate)))
  ) return json({ error: "Check the reservation details, birth date and booking terms." }, 400);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return json({ error: "Reservations are temporarily unavailable." }, 503);

  // Forward the verified user's token so the RPC sees the same auth.uid() as reserve_session.
  const client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: member, error: memberError } = await client
    .from("members")
    .select("date_of_birth")
    .eq("id", user.id)
    .maybeSingle();
  if (memberError || !member)
    return json({ error: "Your account details could not be loaded. Sign in again and try once more." }, 400);
  if (!member.date_of_birth) {
    if (typeof birthDate !== "string")
      return json({ error: "Add your birth date before booking." }, 400);
    const { error: birthDateError } = await client.rpc("set_my_birth_date", {
      p_birth_date: birthDate,
    });
    if (birthDateError)
      return json({ error: "Your birth date could not be saved. Please try again." }, 400);
  }
  const { data, error } = await client.rpc("create_native_reservation", {
    p_session: sessionId,
    p_start: new Date(startsAt).toISOString(),
    p_notes: notes,
    p_expected_price: Number(expectedPricePence),
    p_request_key: requestKey,
    p_terms_accepted: input.termsAccepted,
    p_minor_supervision_confirmed: input.minorSupervisionConfirmed,
  });
  if (error) {
    const conflict = error.code === "23P01" || error.code === "23505" || error.code === "P0001";
    return json({ error: error.message || "That time could not be reserved. Refresh and try again." }, conflict ? 409 : 500);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.booking_id || !Number.isSafeInteger(row.amount_pence) || !row.starts_at)
    return json({ error: "The reservation could not be confirmed." }, 500);
  return json({
    bookingId: row.booking_id,
    amountPence: row.amount_pence,
    currency: "gbp",
    startsAt: row.starts_at,
  }, 201);
}
