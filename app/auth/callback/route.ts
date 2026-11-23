import { NextRequest, NextResponse } from "next/server";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { safeReturn } from "@/lib/booking";
import { isValidBirthDate } from "@/lib/age";
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const tokenType = request.nextUrl.searchParams.get("type");
  const requestedNext = request.nextUrl.searchParams.get("next");
  const invite = tokenType === "invite";
  const store = await cookies();
  const next =
    invite || requestedNext === "/update-password"
      ? invite
        ? "/athlete-signup"
        : requestedNext!
      : requestedNext
        ? safeReturn(requestedNext)
        : safeReturn(store.get("reppd_return")?.value);
  // Next's internal request URL can use localhost instead of the public host.
  const origin = process.env.REPPD_SITE_URL;
  if (!origin)
    return new NextResponse("Account setup is unavailable.", { status: 503 });
  if (invite || accountsEnabled()) {
    const client = await accountClient();
    const { error } = code
      ? await client.auth.exchangeCodeForSession(code)
      : tokenHash &&
          ["signup", "invite", "recovery", "email_change"].includes(
            tokenType ?? "",
          )
        ? await client.auth.verifyOtp({
            token_hash: tokenHash,
            type: tokenType as
              | "signup"
              | "invite"
              | "recovery"
              | "email_change",
          })
        : { error: new Error("Missing authentication code") };
    if (!error) {
      const pendingBirthDate = store.get("reppd_signup_birth_date")?.value;
      if (pendingBirthDate && isValidBirthDate(pendingBirthDate)) {
        const { error: birthDateError } = await client.rpc("set_my_birth_date", {
          p_birth_date: pendingBirthDate,
        });
        store.delete("reppd_signup_birth_date");
        if (birthDateError)
          return NextResponse.redirect(new URL("/signup?birthdate=failed", origin));
      }
      store.delete("reppd_return");
      return NextResponse.redirect(new URL(next, origin));
    }
  }
  return NextResponse.redirect(
    new URL(
      next === "/update-password"
        ? "/forgot-password?reset=failed"
        : next === "/athlete-signup"
          ? "/athlete-signup?invite=failed"
          : "/login?confirmation=failed",
      origin,
    ),
  );
}
