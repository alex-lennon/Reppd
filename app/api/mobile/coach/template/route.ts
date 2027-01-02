import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { createClient } from "@supabase/supabase-js";
import { uuidPattern } from "@/lib/training-offers";

export const dynamic = "force-dynamic";
const reply = (body:unknown,status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const retry = () => reply({error:"Could not confirm this template. Check the same template before trying again."},503);
const invalid = () => reply({error:"Check the template name, duration, Monday start date and workout slots."},400);
const integer = (v:unknown,min:number,max:number):v is number => typeof v==="number" && Number.isInteger(v) && v>=min && v<=max;
const date = (v:unknown):v is string => {
  if(typeof v!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith("0000"))return false;
  const d=new Date(v+"T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(v) && d.getUTCDay()===1;
};
const v4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Workout={week_number:number;day_of_week:number;time_of_day:"AM"|"PM";title:string;details:string};
function parseWorkouts(value:unknown,weeks:number):Workout[]|null {
  if(!Array.isArray(value)||value.length>728)return null;
  const result:Workout[]=[],seen=new Set<string>();
  for(const w of value){
    if(!w||typeof w!=="object"||Array.isArray(w)||Object.keys(w).some(k=>!["week_number","day_of_week","time_of_day","title","details"].includes(k))
      ||!integer(w.week_number,1,weeks)||!integer(w.day_of_week,0,6)||!["AM","PM"].includes(w.time_of_day)
      ||typeof w.title!=="string"||!w.title.trim()||w.title.length>120||typeof w.details!=="string"||w.details.length>2000)return null;
    const slot=[w.week_number,w.day_of_week,w.time_of_day].join(":");
    if(seen.has(slot))return null;
    seen.add(slot);result.push({week_number:w.week_number,day_of_week:w.day_of_week,time_of_day:w.time_of_day,title:w.title,details:w.details});
  }
  return result;
}
// Disabled until separately approved. No runner, request, sharing, approval,
// payment or email fields are accepted. Inspect never writes; create is bound
// to the reviewed UUID and snapshot and cannot overwrite any earlier template.
export async function POST(request:Request) {
  if(process.env.REPPD_NATIVE_PRIVATE_TEMPLATE_ENABLED!=="true")return reply({error:"Use the website to save reusable plans."},404);
  try{
    const user=await mobileUser(request);
    if(!user||!uuidPattern.test(user.id)||user.is_anonymous)return reply({error:"Sign in again to continue."},401);
    let raw:unknown;try{raw=await request.json();}catch{return invalid();}
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return invalid();
    const input=raw as Record<string,unknown>;
    const {action,templateId,title,weeks,startsOn,workouts}=input;
    if(Object.keys(input).some(k=>!["action","templateId","title","weeks","startsOn","workouts"].includes(k))
      ||(action!=="inspect"&&action!=="create")||typeof templateId!=="string"||!v4.test(templateId)
      ||typeof title!=="string"||!title.trim()||title.trim().length>120||!integer(weeks,1,52)||!date(startsOn))return invalid();
    const sessions=parseWorkouts(workouts,weeks);if(!sessions)return invalid();
    const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if(!token||!url||!key)return retry();
    const client=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:`Bearer ${token}`}}});
    const {data,error}=await client.rpc("create_mobile_private_template",{
      p_coach_id:user.id,p_template_id:templateId,p_title:title.trim(),p_weeks:weeks,p_starts_on:startsOn,p_sessions:sessions,p_create:action==="create",
    });
    if(error)return retry();
    if(data==="forbidden")return reply({error:"Coach access is required."},403);
    if(data==="invalid")return invalid();
    if(data==="missing"&&action==="inspect")return reply({status:"not_confirmed"});
    if(data==="conflict")return reply({error:"This template ID could not be confirmed. Nothing was overwritten."},409);
    if(data!=="saved")return retry();
    return reply({status:"saved",templateId});
  }catch{return retry();}
}
