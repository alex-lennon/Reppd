const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// Isolated in-memory SQL fixture only, with no Supabase connection.
// PGLITE_MODULE points to a separate pinned @electric-sql/pglite@0.3.15 install.
if (!process.env.PGLITE_MODULE) throw Error('Set PGLITE_MODULE to the isolated pinned PGlite installation.');
const { PGlite } = require(process.env.PGLITE_MODULE);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,plan,otherPlan,locked,shared,active] = [1,2,3,11,12,13,14,15].map(id);
(async()=>{
const db = new PGlite();
try {
await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
create table public.members(id uuid primary key, role text not null);
create table public.training_plans(id uuid primary key,coach_id uuid not null references members(id),runner_id uuid not null references members(id),title text not null check(length(trim(title)) between 1 and 120),duration_weeks integer not null check(duration_weeks between 1 and 52),starts_on date not null,support_days integer not null check(support_days between 0 and 365),status text not null);
create table public.training_plan_sessions(id uuid primary key default gen_random_uuid(),plan_id uuid not null references training_plans(id),week_number integer not null check(week_number between 1 and 52),day_of_week integer not null check(day_of_week between 0 and 6),time_of_day text not null check(time_of_day in ('AM','PM')),title text not null check(length(trim(title)) between 1 and 120),details text not null check(length(details)<=2000),unique(plan_id,week_number,day_of_week,time_of_day));
create table public.training_plan_email_sends(plan_id uuid not null references training_plans(id),week_number integer not null);
grant select on members to authenticated;
grant select,update on training_plans to authenticated;
grant select,insert,update,delete on training_plan_sessions to authenticated;
grant select on training_plan_email_sends to authenticated;
alter table members enable row level security;
alter table training_plans enable row level security;
alter table training_plan_sessions enable row level security;
alter table training_plan_email_sends enable row level security;
create policy own_member_read on members for select to authenticated using (id=(select auth.uid()));
create policy plan_participants on training_plans for select to authenticated using(coach_id=(select auth.uid()) or (runner_id=(select auth.uid()) and status in ('active','completed')));
create policy coach_update_plans on training_plans for update to authenticated using(coach_id=(select auth.uid())) with check(coach_id=(select auth.uid()));
create policy coach_manage_plan_sessions on training_plan_sessions for all to authenticated using(exists(select 1 from training_plans p where p.id=plan_id and p.coach_id=(select auth.uid()))) with check(exists(select 1 from training_plans p where p.id=plan_id and p.coach_id=(select auth.uid())));
create policy coach_view_plan_email_sends on training_plan_email_sends for select to authenticated using(exists(select 1 from training_plans p where p.id=plan_id and p.coach_id=(select auth.uid())));
`);
await db.exec(fs.readFileSync(path.join(process.argv[2] || path.resolve(__dirname,'../..'),'database/training-plan-draft-editing.sql'),'utf8'));
const privilege = await db.query("select has_function_privilege('anon','public.edit_training_plan_draft(uuid,uuid,uuid,integer,text,integer,date,integer,jsonb)','execute') as anon, has_function_privilege('authenticated','public.edit_training_plan_draft(uuid,uuid,uuid,integer,text,integer,date,integer,jsonb)','execute') as auth");
assert.deepEqual(privilege.rows,[{anon:false,auth:true}]);
await db.query("insert into members values ($1,'athlete'),($2,'runner'),($3,'athlete')",[coach,runner,other]);
for(const [p,c,status] of [[plan,coach,'draft'],[otherPlan,other,'draft'],[locked,coach,'draft'],[shared,coach,'draft'],[active,coach,'active']]){
 await db.query("insert into training_plans(id,coach_id,runner_id,title,duration_weeks,starts_on,support_days,status,draft_revision) values($1,$2,$3,'Old title',4,'2027-01-04',14,$4,7)",[p,c,runner,status]);
 await db.query("insert into training_plan_sessions(plan_id,week_number,day_of_week,time_of_day,title,details) values($1,1,0,'AM','Old workout','Keep'),($1,4,6,'PM','Later workout','45 min')",[p]);
}
await db.query("update training_plans set draft_approval_started_at=now() where id=$1",[locked]);
await db.query("insert into training_plan_email_sends values($1,1)",[shared]);
const snapshot=async() => ({
 plans:(await db.query("select id,title,duration_weeks,starts_on,support_days,draft_revision,status from training_plans order by id")).rows,
 workouts:(await db.query("select plan_id,week_number,day_of_week,time_of_day,title,details from training_plan_sessions order by plan_id,week_number")).rows,
 emails:(await db.query("select * from training_plan_email_sends")).rows,
});
const before=await snapshot();
const actAs=async user=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role authenticated');};
const sessions=[{week_number:1,day_of_week:0,time_of_day:'AM',title:'Updated',details:'30 min'},{week_number:4,day_of_week:6,time_of_day:'PM',title:'Later workout',details:'45 min'}];
const save=async({p=plan,c=coach,r=runner,rev=7,weeks=4,rows=sessions}={})=>(await db.query("select public.edit_training_plan_draft($1::uuid,$2::uuid,$3::uuid,$4::integer,$5::text,$6::integer,$7::date,$8::integer,$9::jsonb) as saved",[c,p,r,rev,'New title',weeks,'2027-01-04',21,JSON.stringify(rows)])).rows[0].saved;
await actAs(runner);assert.equal(await save(),false);
await actAs(other);assert.equal(await save(),false);
await actAs(coach);
for(const args of [{p:otherPlan},{r:other},{rev:6},{p:locked},{p:shared},{p:active},{weeks:2}])assert.equal(await save(args),false);
await assert.rejects(save({rows:[sessions[0],sessions[0]]}));
await db.exec('reset role');
assert.deepEqual(await snapshot(),before,'failed and conflicting calls did not drop existing workouts');
await actAs(coach);assert.equal(await save(),true);assert.equal(await save(),false);
await db.exec('reset role');
const after=await snapshot();
const edited=after.plans.find(x=>x.id===plan);assert.equal(edited.draft_revision,8);assert.equal(edited.title,'New title');assert.equal(edited.support_days,21);
assert.deepEqual(after.workouts.filter(x=>x.plan_id!==plan),before.workouts.filter(x=>x.plan_id!==plan));
assert.deepEqual(after.workouts.filter(x=>x.plan_id===plan).map(({plan_id,...rest})=>rest),sessions);
assert.deepEqual(after.emails,before.emails);
assert.deepEqual(after.plans.filter(x=>x.id!==plan),before.plans.filter(x=>x.id!==plan));
console.log('PASS existing draft RPC: authenticated only; role, ownership, runner, stale revision, approval lock and sends; invalid duplicate rollback; exact successful replacement preserving other plans and sends');
} finally {await db.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
