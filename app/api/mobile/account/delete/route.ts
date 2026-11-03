import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { deleteReppdAccount } from "@/lib/account-deletion";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const user = await mobileUser(request);
  if (!user) return reply({ error: "Sign in again to continue." }, 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) || (body as Record<string, unknown>).confirm !== "delete") {
    return reply({ error: "Confirm account deletion to continue." }, 400);
  }

  try {
    await deleteReppdAccount(user.id);
    return reply({ deleted: true });
  } catch (cause) {
    return reply({ error: cause instanceof Error ? cause.message : "Your account could not be deleted. Please try again or contact support." }, 503);
  }
}
