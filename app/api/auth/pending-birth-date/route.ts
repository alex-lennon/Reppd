import { NextRequest, NextResponse } from "next/server";
import { isValidBirthDate } from "@/lib/age";

export async function POST(request: NextRequest) {
  const expectedOrigin = process.env.REPPD_SITE_URL;
  if (!expectedOrigin || request.headers.get("origin") !== expectedOrigin)
    return NextResponse.json({ error: "This sign-up request could not be confirmed." }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid birth date." }, { status: 400 });
  }
  const birthDate = (body as { birthDate?: unknown } | null)?.birthDate;
  if (typeof birthDate !== "string" || !isValidBirthDate(birthDate))
    return NextResponse.json({ error: "Enter a valid birth date. You must be at least 13." }, { status: 400 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set("reppd_signup_birth_date", birthDate, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return response;
}
