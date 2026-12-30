// Tests the checked-in existing request handoff SQL, not a production DB.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE to isolated pinned @electric-sql/pglite@0.3.15');
const {PGlite}=require(process.env.PGLITE_MODULE);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,accepted,second,pending,invalid]=[1,2,3,11,12,13,14].map(id);
(async()=>{
 const db=new PGlite();
 try{
 await db.exec(`
 create role anon; create role authenticated;
 create schema auth; create schema private;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 create table members(id uuid primary key,role text not null);
 create table training_plan_requests(id uuid primary key,athlete_id uuid not null references members(id),runner_id uuid not null references members(id),status text not null);
 create table training_plans(id uuid primary key default gen_random_uuid(),coach_id uuid not null references members(id),runner_id uuid not null references members(id),title text not null check(length(trim(title)) between 1 and 120),duration_weeks integer not null check(duration_weeks between 1 and 52),starts_on date not null,support_days integer not null check(support_days between 0 and 365),status text not null);
 create table training_plan_sessions(id uuid primary key default gen_random_uuid(),plan_id uuid not null references training_plans(id),week_number integer not null check(week_number between 1 and 52),day_of_week integer not null check(day_of_week between 0 and 6),time_of_day text not null check(time_of_day in ('AM','PM')),title text not null check(length(trim(title)) between 1 and 120),details text not null check(length(details)<=2000),unique(plan_id,week_number,day_of_week,time_of_day));
 grant select on members,training_plan_requests to authenticated;
 grant select,insert,update on training_plans,training_plan_sessions to authenticated;
 alter table members enable row level security; alter table training_plan_requests enable row level security;
 alter table training_plans enable row level security; alter table training_plan_sessions enable row level security;
 create policy own_member_read on members for select to authenticated using(id=(select auth.uid()));
 create policy request_participants on training_plan_requests for select to authenticated using((select auth.uid()) in (athlete_id,runner_id));
 create policy plan_participants on training_plans for select to authenticated using(coach_id=(select auth.uid()) or (runner_id=(select auth.uid()) and status in ('active','completed')));
 create policy coach_create_plans on training_plans for insert to authenticated with check(coach_id=(select auth.uid()) and exists(select 1 from members where id=(select auth.uid()) and role='athlete'));
 create policy coach_update_plans on training_plans for update to authenticated using(coach_id=(select auth.uid())) with check(coach_id=(select auth.uid()));
 create policy coach_manage_plan_sessions on training_plan_sessions for all to authenticated using(exists(select 1 from training_plans p where p.id=plan_id and p.coach_id=(select auth.uid()))) with check(exists(select 1 from training_plans p where p.id=plan_id and p.coach_id=(select auth.uid())));
 `);
 await db.exec(fs.readFileSync(path.join(__dirname,'../database/training-plan-request-handoff.sql'),'utf8'));
 const grants=await db.query("select has_function_privilege('anon','public.save_training_plan_from_request(uuid,text,integer,date,integer,jsonb)','execute') as anon, has_function_privilege('authenticated','public.save_training_plan_from_request(uuid,text,integer,date,integer,jsonb)','execute') as auth");
 assert.deepEqual(grants.rows,[{anon:false,auth:true}]);
 await db.query("insert into members values ($1,'athlete'),($2,'runner'),($3,'athlete')",[coach,runner,other]);
 for(const [r,status] of [[accepted,'accepted'],[second,'accepted'],[pending,'pending'],[invalid,'accepted']])
   await db.query("insert into training_plan_requests values($1,$2,$3,$4)",[r,coach,runner,status]);
 const as=async(user,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+role);};
 const save=async({r=accepted,title='Fixture private draft',weeks=8,date='2027-01-04',support=14,sessions=[]}={})=>(await db.query("select public.save_training_plan_from_request($1::uuid,$2::text,$3::integer,$4::date,$5::integer,$6::jsonb) as id",[r,title,weeks,date,support,JSON.stringify(sessions)])).rows[0].id;
 await as('','anon');await assert.rejects(save());
 await as(runner);assert.equal(await save(),null);
 await as(other);assert.equal(await save(),null);
 await as(coach);assert.equal(await save({r:pending}),null);
 assert.equal(await save({date:'2027-01-05'}),null);assert.equal(await save({weeks:53}),null);
 const first=await save();assert.ok(first);
 assert.equal(await save({title:'No overwrite',weeks:1}),first);
 const workout={week_number:1,day_of_week:0,time_of_day:'AM',title:'Run',details:'Easy'};
 const distinct=await save({r:second,sessions:[workout]});assert.ok(distinct);assert.notEqual(distinct,first);
 await assert.rejects(save({r:invalid,sessions:[workout,workout]}));
 const plans=(await db.query('select id,request_id,runner_id,coach_id,status,title,duration_weeks from training_plans order by request_id')).rows;
 assert.equal(plans.length,2);assert.equal(plans[0].title,'Fixture private draft');assert.equal(plans[0].duration_weeks,8);
 assert.equal(plans[0].runner_id,runner);assert.equal(plans[0].coach_id,coach);assert.equal(plans[0].status,'draft');
 assert.deepEqual((await db.query('select plan_id,title from training_plan_sessions')).rows,[{plan_id:distinct,title:'Run'}]);
 await as(runner);assert.equal((await db.query('select * from training_plans')).rows.length,0);
 await db.exec('reset role');await db.query("update training_plans set status='active' where id=$1",[first]);
 await as(coach);assert.equal(await save({title:'Do not replace active'}),first);
 assert.equal((await db.query('select status,title from training_plans where id=$1',[first])).rows[0].status,'active');
 await db.exec('reset role');
 assert.equal((await db.query("select count(*)::int n from training_plan_requests where status='accepted'")).rows[0].n,3);
 console.log('PASS existing request RPC: exact roles, accepted request, one draft per request, atomic rollback, existing active untouched, private drafts not visible to runner');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
