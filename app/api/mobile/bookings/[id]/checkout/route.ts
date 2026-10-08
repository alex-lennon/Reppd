import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { CheckoutSessionError, createCheckoutSessionForRunner } from "@/lib/checkout-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await mobileUser(request);
  if (!user) return NextResponse.json({ code: "authentication_required", error: "Sign in again to continue." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const { id } = await context.params;
  try {
    const checkoutUrl = await createCheckoutSessionForRunner(id, user.id);
    const parsed = new URL(checkoutUrl);
    if (parsed.protocol !== "https:" || parsed.hostname !== "checkout.stripe.com")
      return NextResponse.json({ code: "payment_unavailable", error: "The secure payment page could not be opened." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ checkoutUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    if (cause instanceof CheckoutSessionError)
      return NextResponse.json({ code: cause.code, error: cause.message }, { status: cause.status, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ code: "payment_unavailable", error: "Payment could not be prepared. Please try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
