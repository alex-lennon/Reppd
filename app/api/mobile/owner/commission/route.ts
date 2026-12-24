import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Development candidate. Do not enable in production until the native screen and
// scoped backend have been reviewed together.
export async function GET(request: Request) {
  if (process.env.REPPD_NATIVE_OWNER_COMMISSION_ENABLED !== "true") {
    return reply({ error: "Owner commission is available on the website." }, 404);
  }
  try {
    const user = await mobileUser(request);
    if (!user) return reply({ error: "Sign in again to continue." }, 401);
    const db = adminClient();
    const { data: owner, error: ownerError } = await db.from("site_admins")
      .select("user_id").eq("user_id", user.id).maybeSingle();
    if (ownerError) return reply({ error: "Owner access could not be checked." }, 503);
    if (owner?.user_id !== user.id) return reply({ error: "Owner access is required." }, 403);

    // Match the existing web dashboard: paid bookings, UTC month boundary,
    // and its historical 20% estimate when the saved fee is absent or zero.
    // No profile, identity, Stripe or invitation reads; never update anything.
    const now = new Date();
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    let allTimePence = 0, monthPence = 0, estimatedBookingCount = 0;
    const size = 1000;
    for (let offset = 0; ; offset += size) {
      const { data, error } = await db.from("bookings")
        .select("price_pence,platform_fee_pence,paid_at")
        .eq("payment_status", "paid").not("paid_at", "is", null)
        .order("paid_at", { ascending: false }).order("id", { ascending: true })
        .range(offset, offset + size - 1);
      if (error || !data) return reply({ error: "Commission totals could not be loaded." }, 503);
      for (const row of data) {
        const fee = row.platform_fee_pence || Math.floor(row.price_pence * 2000 / 10000);
        if (!row.platform_fee_pence) estimatedBookingCount++;
        allTimePence += fee;
        if (Date.parse(row.paid_at) >= monthStart) monthPence += fee;
      }
      if (data.length < size) break;
    }
    return reply({ commission: { allTimePence, monthPence, estimatedBookingCount } });
  } catch {
    return reply({ error: "Commission totals could not be loaded." }, 503);
  }
}
