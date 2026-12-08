import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { adminClient } from "@/lib/supabase/admin";
import { accountsEnabled } from "@/lib/supabase/server";
import { changeTrainingRequest, createTrainingRequest } from "@/lib/training-requests";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  // Opt in only after a separately approved backend deployment.
  if (!accountsEnabled() || process.env.REPPD_MOBILE_TRAINING_REQUESTS !== "true")
    return reply({ code: "WEB_ONLY", error: "Manage your request on the Reppd website." }, 404);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return reply({ error: "Use a valid request." }, 415);
  try {
    const user = await mobileUser(request);
    if (!user || user.is_anonymous) return reply({ error: "Sign in again to continue." }, 401);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body))
      return reply({ error: "Use a valid request." }, 400);
    const { data: member, error } = await adminClient().from("members")
      .select("role,full_name").eq("id", user.id).maybeSingle();
    if (error) return reply({ error: "Your account could not be checked. Please try again." }, 503);
    if (member?.role !== "runner") return reply({ error: "Use a runner account to manage training requests." }, 403);
    const actor = { id: user.id, role: member.role, name: member.full_name };
    if (body.action === "create" && typeof body.slug === "string" && typeof body.key === "string"
        && typeof body.note === "string" && Number.isSafeInteger(body.pence) && body.pence >= 0
        && typeof body.name === "string" && body.name.length <= 120
        && (body.weeks === null || (Number.isSafeInteger(body.weeks) && body.weeks > 0))) {
      const result = await createTrainingRequest(actor, { slug: body.slug, key: body.key, note: body.note,
        reviewed: { pence: body.pence, weeks: body.weeks, name: body.name } });
      if (!result.ok) return reply({ error: result.error }, result.status);
      revalidatePath("/training-plans");
      revalidatePath("/dashboard/athlete/plans");
      return reply({ status: "pending", alreadyPending: result.alreadyPending }, result.alreadyPending ? 200 : 201);
    }
    if (body.action === "cancel" && typeof body.id === "string") {
      const result = await changeTrainingRequest(actor, body.id, "cancelled");
      if (!result.ok) return reply({ error: result.error }, result.status);
      revalidatePath("/training-plans");
      revalidatePath("/dashboard/athlete/plans");
      return reply({ status: "cancelled" });
    }
    return reply({ error: "Check your request and try again." }, 400);
  } catch {
    return reply({ error: "Training requests are temporarily unavailable. Please try again." }, 503);
  }
}
