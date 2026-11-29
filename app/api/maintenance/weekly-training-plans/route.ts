import { adminClient } from "@/lib/supabase/admin";
import { sendWeeklyTrainingPlanEmail } from "@/lib/booking-email";

export const dynamic = "force-dynamic";
const dayIndex:Record<string,number>={Mon:0,Tue:1,Wed:2,Thu:3,Fri:4,Sat:5,Sun:6};

export async function GET(request:Request) {
  const secret=process.env.CRON_SECRET;
  if(!secret||request.headers.get("authorization")!==`Bearer ${secret}`) return new Response("Unauthorized",{status:401});
  const db=adminClient(); const now=new Date();
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",weekday:"short",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  const day=dayIndex[values.weekday]; const hour=Number(values.hour);
  const currentLocal=new Date(`${values.year}-${values.month}-${values.day}T00:00:00Z`);
  const monday=new Date(currentLocal); monday.setUTCDate(monday.getUTCDate()-day);
  const weekKey=monday.toISOString().slice(0,10);
  const {data:plans,error}=await db.from("training_plans").select("id,title,runner_id,starts_on,duration_weeks,weekly_email_day_of_week,weekly_email_hour,weekly_email_week_key").eq("status","active").eq("weekly_email_enabled",true).eq("weekly_email_day_of_week",day).eq("weekly_email_hour",hour).limit(100);
  if(error)return Response.json({error:"Could not load weekly plan emails."},{status:500});
  let sent=0; let skipped=0;
  for(const plan of plans??[]){
    if(!plan.runner_id||plan.weekly_email_week_key===weekKey){skipped++;continue;}
    const starts=new Date(`${plan.starts_on}T00:00:00Z`);
    const weekNumber=Math.floor((currentLocal.getTime()-starts.getTime())/(7*86400000))+1;
    if(weekNumber<1||weekNumber>plan.duration_weeks){skipped++;continue;}
    const [{data:runner},{data:sessions}]=await Promise.all([
      db.auth.admin.getUserById(plan.runner_id),
      db.from("training_plan_sessions").select("day_of_week,time_of_day,title,details").eq("plan_id",plan.id).eq("week_number",weekNumber).order("day_of_week").order("time_of_day")
    ]);
    if(!runner?.user?.email){skipped++;continue;}
    const weekdays=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
    const ok=await sendWeeklyTrainingPlanEmail(runner.user.email,runner.user.user_metadata?.full_name||"runner",plan.title,weekNumber,(sessions??[]).map(s=>({day:weekdays[s.day_of_week],period:s.time_of_day,title:s.title,details:s.details})));
    if(ok){await db.from("training_plans").update({weekly_email_week_key:weekKey}).eq("id",plan.id).eq("weekly_email_week_key",plan.weekly_email_week_key);sent++;}else skipped++;
  }
  return Response.json({sent,skipped});
}
