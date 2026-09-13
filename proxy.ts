import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.hostname === "reppd-one.vercel.app") {
    const canonical = request.nextUrl.clone();
    canonical.hostname = "www.reppd.xyz";
    return NextResponse.redirect(canonical, 308);
  }
  let response = NextResponse.next({ request });
  if (
    process.env.REPPD_ACCOUNTS_ENABLED !== "true" ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  )
    return response;
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          values.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );
  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/:path*",
    /* The hostname redirect above needs to see auth links on every route. */
    "/dashboard/:path*",
    "/login",
    "/signup",
    "/forgot-password",
    "/update-password",
    "/auth/:path*",
  ],
};
