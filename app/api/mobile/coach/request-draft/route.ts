import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { uuidPattern } from "@/lib/training-offers";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, {status, headers: {"Cache-Control":"no-store"}});
const unavailable = () => reply({error:"This training request is no longer available."}, 404);
const retry = () => reply({error:"Could not confirm the request draft. Reopen the request before trying again."}, 503);
const isUuid = (value: unknown): value is string => typeof value === "string" && uuidPattern.test(value);
const integer = (value: unknown,min:number,max:number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
function monday(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) && date.getUTCDay() === 1;
}

// Development-only, no email, approval or payment. A confirmed create saves
// an empty private draft only, using the same idempotent RPC as the website.
export async function POST(request: Request) {
  if (process.env.REPPD_NATIVE_REQUEST_DRAFT_ENABLED !== "true") return reply({error:"Use the website to manage this request."},404);
  try {
    const user = await mobileUser(request);
    if (!user || !isUuid(user.id)) return reply({error:"Sign in again to continue."},401);
    let raw: unknown;
    try { raw = await request.json(); } catch { return reply({error:"Send a valid request."},400); }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return reply({error:"Send a valid request."},400);
    const input = raw as Record<string,unknown>;
    const {action,requestId} = input;
    if (!isUuid(requestId) || (action !== "inspect" && action !== "create")) return reply({error:"Choose an accepted request."},400);
    if (action === "create" && (
      !isUuid(input.runnerId) || typeof input.offerName !== "string" || !input.offerName.trim() || input.offerName.length > 80 ||
      (input.requestedWeeks !== null && !integer(input.requestedWeeks,1,52)) ||
      typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 120 ||
      !integer(input.weeks,1,52) || !monday(input.startsOn) || !integer(input.supportDays,0,365)
    )) return reply({error:"Check the draft name, duration, Monday start date and support period."},400);
    const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key || !token) return retry();
    const client = createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:`Bearer ${token}`}}});
    const {data:member,error:memberError} = await client.from("members").select("id,role").eq("id",user.id).maybeSingle();
    if (memberError) return retry();
    if (member?.id !== user.id || member.role !== "athlete") return reply({error:"Coach access is required."},403);
    const {data:row,error:requestError} = await client.from("training_plan_requests")
      .select("id,athlete_id,runner_id,status,offer_name,duration_weeks").eq("id",requestId).eq("athlete_id",user.id).eq("status","accepted").maybeSingle();
    if (requestError) return retry();
    if (!row || row.id !== requestId || row.athlete_id !== user.id || row.status !== "accepted" ||
      !isUuid(row.runner_id) || row.runner_id === user.id || typeof row.offer_name !== "string" ||
      !row.offer_name.trim() || row.offer_name.length > 80 || (row.duration_weeks !== null && !integer(row.duration_weeks,1,52)))
      return unavailable();
    // The web action checks the runner's current role server-side as well.
    // The caller cannot select a different runner; no email/profile is read.
    const {data:runner,error:runnerError} = await adminClient().from("members").select("id,role").eq("id",row.runner_id).maybeSingle();
    if (runnerError) return retry();
    if (runner?.id !== row.runner_id || runner.role !== "runner") return unavailable();
    if (action === "create" && (input.runnerId !== row.runner_id || input.offerName !== row.offer_name || input.requestedWeeks !== row.duration_weeks))
      return reply({error:"This request changed. Reopen it before creating a draft."},409);
    const details = {id:row.id,runnerId:row.runner_id,offerName:row.offer_name,requestedWeeks:row.duration_weeks};
    async function linked() {
      const {data:plan,error} = await client.from("training_plans").select("id,coach_id,runner_id,request_id,status,draft_approval_started_at")
        .eq("request_id",requestId).eq("coach_id",user!.id).eq("runner_id",row!.runner_id).maybeSingle();
      if (error) throw Error("Could not verify linked plan");
      if (!plan) return null;
      if (!isUuid(plan.id) || plan.coach_id !== user!.id || plan.runner_id !== row!.runner_id || plan.request_id !== requestId ||
        !["draft","active","completed"].includes(plan.status) || (plan.draft_approval_started_at !== null && typeof plan.draft_approval_started_at !== "string"))
        throw Error("Mismatched linked plan");
      return {id:plan.id,status:plan.status,approvalStarted:plan.draft_approval_started_at !== null};
    }
    const existing = await linked();
    if (existing || action === "inspect") return reply({request:details,plan:existing});
    // Existing RPC reconciles a concurrent create with the unique request key.
    // Never overwrite any existing plan, and never mark it as newly created.
    const {data:id,error:saveError} = await client.rpc("save_training_plan_from_request",{
      p_request_id:requestId,p_title:(input.title as string).trim(),p_weeks:input.weeks,
      p_starts_on:input.startsOn,p_support_days:input.supportDays,p_sessions:[],
    });
    if (saveError || !isUuid(id)) return retry();
    const plan = await linked();
    if (!plan || plan.id !== id) return retry();
    return reply({request:details,plan});
  } catch { return retry(); }
}
