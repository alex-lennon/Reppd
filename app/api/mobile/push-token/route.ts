import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { sendPendingPushNotifications } from "@/lib/push-notifications";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const expoToken = /^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{8,256}\]$/;

export async function POST(request: Request) {
  const user = await mobileUser(request);
  if (!user) return reply({ error: "Sign in again to continue." }, 401);
  let body: unknown;
  try { body = await request.json(); } catch { return reply({ error: "Send a valid push token." }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "Send a valid push token." }, 400);
  const input = body as Record<string, unknown>;
  if (typeof input.expoPushToken !== "string" || !expoToken.test(input.expoPushToken)
    || !["ios", "android"].includes(String(input.platform))
    || (input.deviceName !== null && input.deviceName !== undefined && (typeof input.deviceName !== "string" || input.deviceName.length > 100)))
    return reply({ error: "The push token or device details are invalid." }, 400);
  const { error } = await adminClient().from("push_device_tokens").upsert({
    expo_push_token: input.expoPushToken,
    user_id: user.id,
    platform: input.platform,
    device_name: typeof input.deviceName === "string" ? input.deviceName : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "expo_push_token" });
  if (error) return reply({ error: "Push notifications could not be enabled on this device." }, 503);
  try { await sendPendingPushNotifications(); } catch { /* Token registration remains successful if queued delivery is delayed. */ }
  return reply({ registered: true });
}

export async function DELETE(request: Request) {
  const user = await mobileUser(request);
  if (!user) return reply({ error: "Sign in again to continue." }, 401);
  let body: unknown;
  try { body = await request.json(); } catch { return reply({ error: "Send a valid push token." }, 400); }
  const token = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).expoPushToken : null;
  if (typeof token !== "string" || !expoToken.test(token)) return reply({ error: "The push token is invalid." }, 400);
  const { error } = await adminClient().from("push_device_tokens").delete().eq("expo_push_token", token).eq("user_id", user.id);
  if (error) return reply({ error: "Push notifications could not be disabled on this device." }, 503);
  return reply({ registered: false });
}
