import { NextRequest, NextResponse } from "next/server";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { safeReturn } from "@/lib/booking";
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next");
  const invite = request.nextUrl.searchParams.get("type") === "invite";
  const store = await cookies();
  const next =
    invite || requestedNext === "/update-password"
      ? invite
        ? "/update-password"
        : requestedNext!
      : safeReturn(store.get("reppd_return")?.value);
  // Next's internal request URL can use localhost instead of the public host.
  const origin = process.env.REPPD_SITE_URL;
  if (!origin)
    return new NextResponse("Account setup is unavailable.", { status: 503 });
  if (code && accountsEnabled()) {
    const client = await accountClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) {
      store.delete("reppd_return");
      return NextResponse.redirect(new URL(next, origin));
    }
  }
  return NextResponse.redirect(
    new URL(
      next === "/update-password"
        ? "/forgot-password?reset=failed"
        : "/login?confirmation=failed",
      origin,
    ),
  );
}
