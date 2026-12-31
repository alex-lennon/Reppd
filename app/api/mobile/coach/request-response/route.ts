import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { adminClient } from "@/lib/supabase/admin";
import { uuidPattern } from "@/lib/training-offers";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, {status, headers: {"Cache-Control":"no-store"}});
const unavailable = () => reply({error:"This training request is no longer available."},404);
const stale = () => reply({error:"This request changed. Check its latest status before responding."},409);
const uncertain = () => reply({error:"Could not confirm the request status. Check the latest status before trying again."},503);
const coachOnly = () => reply({error:"Coach access is required."},403);
const uuid = (v:unknown): v is string => typeof v === "string" && uuidPattern.test(v);
const integer = (v:unknown,min:number,max:number):v is number => typeof v==="number" && Number.isInteger(v) && v>=min && v<=max;
const offer = (v:unknown):v is string => typeof v==="string" && !!v.trim() && v.length<=80;
const weeks = (v:unknown) => v===null || integer(v,1,52);

type RequestView = {id:string;runnerId:string;offerName:string;requestedWeeks:number|null;pricePence:number;status:"pending"|"accepted"|"declined"|"cancelled"};
const fields = "id,athlete_id,runner_id,offer_name,duration_weeks,price_pence,status";

// Deliberately disabled until the separate backend and app flow are approved.
// No training-plan creation, approval, email, payment, or other mutation.
export async function POST(request: Request) {
  if (process.env.REPPD_NATIVE_COACH_REQUEST_RESPONSE_ENABLED!=="true")
    return reply({error:"Use the website to manage this request."},404);
  try {
    const user = await mobileUser(request);
    if (!user || !uuid(user.id) || user.is_anonymous) return reply({error:"Sign in again to continue."},401);
    let raw:unknown;
    try {raw=await request.json();} catch {return reply({error:"Send a valid request."},400);}
    if (!raw || typeof raw!=="object" || Array.isArray(raw)) return reply({error:"Send a valid request."},400);
    const input=raw as Record<string,unknown>;
    const {action,requestId}=input;
    if (!uuid(requestId) || (action!=="inspect" && action!=="decide"))
      return reply({error:"Choose a training request."},400);
    if (action==="decide" && (!uuid(input.runnerId) || input.runnerId===user.id ||
      !offer(input.offerName) || !weeks(input.requestedWeeks) || !integer(input.pricePence,1,999999) ||
      (input.decision!=="accepted" && input.decision!=="declined")))
      return reply({error:"Review the request and choose accept or decline."},400);
    const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if(!token || !url || !key)return uncertain();
    const client=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:`Bearer ${token}`}}});
    async function isCoach() {
      const {data,error}=await client.from("members").select("id,role").eq("id",user!.id).maybeSingle();
      if (error) throw Error("Role lookup unavailable");
      return data?.id===user!.id && data.role==="athlete";
    }
    async function read():Promise<RequestView|null> {
      const {data,error}=await client.from("training_plan_requests").select(fields)
        .eq("id",requestId).eq("athlete_id",user!.id).maybeSingle();
      if (error)throw Error("Request lookup unavailable");
      if (!data || data.id!==requestId || data.athlete_id!==user!.id || !uuid(data.runner_id) ||
        data.runner_id===user!.id || !offer(data.offer_name) || !weeks(data.duration_weeks) ||
        !integer(data.price_pence,1,999999) || !["pending","accepted","declined","cancelled"].includes(data.status))return null;
      return {id:data.id,runnerId:data.runner_id,offerName:data.offer_name,requestedWeeks:data.duration_weeks,
        pricePence:data.price_pence,status:data.status};
    }
    if (!await isCoach())return coachOnly();
    const current=await read();
    if (!current)return unavailable();
    if (action==="inspect")return await isCoach()?reply({request:current}):coachOnly();
    if (current.status!=="pending" || current.runnerId!==input.runnerId ||
      current.offerName!==input.offerName || current.requestedWeeks!==input.requestedWeeks ||
      current.pricePence!==input.pricePence)return stale();
    // Only the verified server can execute this function. It locks/checks
    // the current member role and compares the exact pending snapshot atomically.
    const {data:changed,error}=await adminClient().rpc("respond_mobile_coach_training_request",{
      p_coach_id:user.id,p_request_id:requestId,p_runner_id:current.runnerId,p_offer_name:current.offerName,
      p_requested_weeks:current.requestedWeeks,p_price_pence:current.pricePence,p_decision:input.decision,
    });
    if (error)return uncertain();
    if (changed!==true)return stale();
    if (!await isCoach())return coachOnly();
    const saved=await read();
    if (!saved || saved.status!==input.decision || saved.runnerId!==current.runnerId ||
      saved.offerName!==current.offerName || saved.requestedWeeks!==current.requestedWeeks ||
      saved.pricePence!==current.pricePence || !await isCoach())return uncertain();
    return reply({request:saved});
  }catch{return uncertain();}
}
