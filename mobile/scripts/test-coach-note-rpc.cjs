const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
if (!process.env.PGLITE_MODULE) throw Error('Set PGLITE_MODULE to isolated pinned @electric-sql/pglite@0.3.15.');
const { PGlite } = require(process.env.PGLITE_MODULE);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,converted,active,otherPlan,draft,completed,convertedPlan] = [1,2,3,4,11,12,13,14,15].map(id);
(async()=>{
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated,anon;
      create table public.members(id uuid primary key, role text not null);
      create table public.training_plans(id uuid primary key,coach_id uuid not null references members(id),runner_id uuid not null references members(id),status text not null,title text not null,coach_notes text not null check(length(coach_notes)<=2000));
      grant select on members to authenticated;
      grant select,update on training_plans to authenticated;
      alter table members enable row level security; alter table training_plans enable row level security;
      create policy own_member_read on members for select to authenticated using(id=(select auth.uid()));
      create policy plan_participants on training_plans for select to authenticated using(coach_id=(select auth.uid()) or (runner_id=(select auth.uid()) and status in ('active','completed')));
      create policy coach_update_plans on training_plans for update to authenticated using(coach_id=(select auth.uid())) with check(coach_id=(select auth.uid()));
    `);
    await db.exec(fs.readFileSync(path.join(__dirname,'../../database/training-plan-general-note-cas.sql'),'utf8'));
    const privilege=await db.query("select has_function_privilege('anon','public.save_training_plan_coach_note(uuid,uuid,uuid,text,text)','execute') as anon, has_function_privilege('authenticated','public.save_training_plan_coach_note(uuid,uuid,uuid,text,text)','execute') as auth");
    assert.deepEqual(privilege.rows,[{anon:false,auth:true}]);
    await db.query("insert into members values ($1,'athlete'),($2,'runner'),($3,'athlete'),($4,'runner')",[coach,runner,other,converted]);
    for(const [p,c,status] of [[active,coach,'active'],[otherPlan,other,'active'],[draft,coach,'draft'],[completed,coach,'completed'],[convertedPlan,converted,'active']])
      await db.query("insert into training_plans values($1,$2,$3,$4,'Fixture title','Original note.')",[p,c,runner,status]);
    const rows=async()=> (await db.query("select * from training_plans order by id")).rows;
    const before=await rows();
    const as=async(user,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+role);};
    const save=async({p=active,c=coach,r=runner,previous='Original note.',note='New note.'}={})=>(await db.query("select public.save_training_plan_coach_note($1::uuid,$2::uuid,$3::uuid,$4::text,$5::text) as saved",[p,c,r,previous,note])).rows[0].saved;
    await as('', 'anon');await assert.rejects(save());
    await as(runner);assert.equal(await save(),false);
    await as(other);assert.equal(await save(),false);
    await as(converted);assert.equal(await save({p:convertedPlan,c:converted}),false);
    await as(coach);
    for(const args of [{p:otherPlan},{r:other},{p:draft},{p:completed},{previous:'Stale note'},{note:null},{note:'x'.repeat(2001)}])
      assert.equal(await save(args),false);
    await db.exec('reset role');assert.deepEqual(await rows(),before);
    await as(coach);const privateNote='Easy, no hills (for now).\n"Slow down", then recover.';
    assert.equal(await save({note:privateNote}),true);
    assert.equal(await save({note:'Overwrite stale'}),false);
    await as(runner);
    assert.equal((await db.query('select coach_notes from training_plans where id=$1',[active])).rows[0].coach_notes,privateNote);
    await as(coach);assert.equal(await save({previous:privateNote,note:''}),true);
    await db.exec('reset role');
    assert.deepEqual(await rows(),before.map(row=>row.id===active?{...row,coach_notes:''}:row));
    console.log('PASS note RPC: anonymous denied, role/owner/runner/status/stale/length checked, exact note only, runner read, remove and preserve other plans');
  } finally {await db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
