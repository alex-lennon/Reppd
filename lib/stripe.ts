import Stripe from "stripe";

let client: Stripe | undefined;

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe payments are not configured.");
  return (client ??= new Stripe(key, { apiVersion: "2026-08-26.dahlia" }));
}

export function stripeCurrency() {
  return "gbp";
}

export function platformFee(amount: number) {
  const bps = Number(process.env.REPPD_PLATFORM_FEE_BPS ?? "0");
  if (!Number.isInteger(bps) || bps < 0 || bps > 10000)
    throw new Error("REPPD_PLATFORM_FEE_BPS must be between 0 and 10000.");
  return Math.floor((amount * bps) / 10000);
}

export function integrationIdentifier(seed?: string) {
  const suffix = seed
    ? seed.replace(/[^a-z0-9]/gi, "").slice(-8).toLowerCase().padStart(8, "0")
    : Math.random().toString(36).slice(2, 10).padEnd(8, "x");
  return `reppd-checkout-${suffix}`;
}
