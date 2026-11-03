import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const siteUrl = process.env.REPPD_SITE_URL;
  if (!supabaseUrl || !publishableKey || !siteUrl) {
    return NextResponse.json({ ready: false, reason: "unavailable" }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const authorizeUrl = new URL("/auth/v1/authorize", supabaseUrl);
    authorizeUrl.searchParams.set("provider", "apple");
    authorizeUrl.searchParams.set("redirect_to", new URL("/auth/callback", siteUrl).toString());
    const response = await fetch(authorizeUrl, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });

    if (response.status >= 300 && response.status < 400) {
      return NextResponse.json({ ready: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const details = await response.text();
    return NextResponse.json({
      ready: false,
      reason: /missing oauth secret/i.test(details) ? "missing-secret" : "unavailable",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ready: false, reason: "unavailable" }, { headers: { "Cache-Control": "no-store" } });
  }
}
