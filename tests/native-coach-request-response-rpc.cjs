'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,requestId,monthlyId]=[1,2,3,21,22].map(id);
const f='public.respond_mobile_coach_training_request';
const sql=fs.readFileSync(path.resolve(__dirname,'../database/training-plan-coach-request-response.sql'),'utf8');
async function main(){
 const db=new PGlite();
 try {
  await db.exec(`
   create role anon; create role authenticated; create role service_role bypassrls;
   create table public.members(id uuid primary key, role text not null);
   create table public.training_plan_requests(id uuid primary key, athlete_id uuid references public.members, runner_id uuid references public.members, offer_name text not null, duration_weeks integer, price_pence integer not null, runner_note text not null, status text not null check(status in ('pending','accepted','declined','cancelled')));
   alter table public.members enable row level security;
   alter table public.training_plan_requests enable row level security;
   grant select,update on public.members,public.training_plan_requests to service_role;
   grant select on public.training_plan_requests to authenticated;
   insert into public.members values ('${coach}','athlete'),('${runner}','runner'),('${other}','athlete');
   insert into public.training_plan_requests values ('${requestId}','${coach}','${runner}','Fixture plan',8,6000,'Keep this note','pending'),('${monthlyId}','${other}','${runner}','Monthly',null,4000,'Other private note','pending');
  `);
  await db.exec(sql);
  const perms=(await db.query(`select has_function_privilege('anon','${f}(uuid,uuid,uuid,text,integer,integer,text)','execute') anon,has_function_privilege('authenticated','${f}(uuid,uuid,uuid,text,integer,integer,text)','execute') authenticated,has_function_privilege('service_role','${f}(uuid,uuid,uuid,text,integer,integer,text)','execute') service,prosecdef from pg_proc where oid='${f}(uuid,uuid,uuid,text,integer,integer,text)'::regprocedure`)).rows[0];
  assert.deepEqual(perms,{anon:false,authenticated:false,service:true,prosecdef:false});
  const defaults=[coach,requestId,runner,'Fixture plan',8,6000,'accepted'];
  const invoke=async(args=defaults)=>(await db.query(`select ${f}($1,$2,$3,$4,$5,$6,$7) as changed`,args)).rows[0].changed;
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role);
   await assert.rejects(()=>invoke(),/permission denied/);
   await db.exec('reset role');
  }
  await db.exec('set role service_role');
  const fresh=async()=> (await db.query('select * from public.training_plan_requests order by id')).rows;
  const original=await fresh();
  for(const [index,value] of [[0,runner],[0,other],[0,null],[1,monthlyId],[2,other],[2,coach],[3,'Stale offer'],[4,7],[4,null],[5,5000],[6,'cancelled'],[6,null]]) {
    const args=[...defaults];args[index]=value;assert.equal(await invoke(args),false);
  }
  assert.deepEqual(await fresh(),original);
  console.log('PASS unauthorized roles, mismatched request, stale offer/duration/price and invalid decision cannot update');
  await db.exec('reset role; update public.members set role=\'runner\' where id=\''+coach+'\'; set role service_role;');
  assert.equal(await invoke(),false);assert.deepEqual(await fresh(),original);
  await db.exec('reset role; update public.members set role=\'athlete\' where id=\''+coach+'\'; set role service_role;');
  assert.equal(await invoke(),true);
  assert.deepEqual(await fresh(),[{...original[0],status:'accepted'},original[1]]);
  assert.equal(await invoke(),false);
  const contrary=[...defaults];contrary[6]='declined';assert.equal(await invoke(contrary),false);
  assert.deepEqual(await fresh(),[{...original[0],status:'accepted'},original[1]]);
  console.log('PASS role conversion denies; exact acceptance only changes status; duplicate and opposite decision cannot overwrite');
  assert.equal(await invoke([other,monthlyId,runner,'Monthly',null,4000,'declined']),true);
  assert.deepEqual(await fresh(),[{...original[0],status:'accepted'},{...original[1],status:'declined'}]);
  await db.exec('reset role; update public.training_plan_requests set status=\'cancelled\' where id=\''+requestId+'\'; set role service_role;');
  assert.equal(await invoke(),false);
  assert.equal((await fresh())[0].status,'cancelled');
  console.log('PASS null monthly duration, exact decline, and runner cancellation preserved');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exit(1);});
