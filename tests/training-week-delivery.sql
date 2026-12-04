-- Run in an isolated seeded PostgreSQL fixture, never against a live database.
-- The fixture provides auth.uid(), anon/authenticated/service_role, an empty
-- members and athlete_profiles table, and the Training Plans SQL already applied.
begin;
create function pg_temp.assert_true(ok boolean, label text) returns void language plpgsql as $$
begin
 if ok is distinct from true then raise exception 'Failed: %', label; end if;
end; $$;

insert into public.members(id,role) values
 ('00000000-0000-4000-8000-000000000001','athlete'),
 ('00000000-0000-4000-8000-000000000002','runner'),
 ('00000000-0000-4000-8000-000000000003','runner');
grant select on public.members to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.training_plans(id,coach_id,runner_id,title,duration_weeks,starts_on,status)
 values ('00000000-0000-4000-8000-000000000010',auth.uid(),'00000000-0000-4000-8000-000000000002','Synthetic plan',4,'2026-12-07','draft');
insert into public.training_plan_sessions (plan_id, week_number, day_of_week, time_of_day, title) values
 ('00000000-0000-4000-8000-000000000010',1,0,'AM','Easy run'),
 ('00000000-0000-4000-8000-000000000010',1,0,'PM','Strength'),
 ('00000000-0000-4000-8000-000000000010',2,0,'PM','Intervals');
select pg_temp.assert_true((select count(*)=3 from public.training_plan_sessions),'coach sees the whole draft');
select pg_temp.assert_true(not has_function_privilege('authenticated','public.change_training_week_delivery(uuid,integer,uuid,uuid,text)','execute'),'approval orchestration stays server-only');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.training_plan_sessions),'runner cannot see draft workouts');
reset role;
set local role service_role;

select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',2,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','claim'
 )='first_week_required','later week waits for week one');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','claim'
 )='claimed','week one claimed');
select pg_temp.assert_true((select status='draft' and draft_approval_started_at is not null from public.training_plans),'claimed draft stays private and locked');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','claim'
 )='pending','double approval does not claim');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','finish'
 )='unavailable','only original delivery finalizes');
select pg_temp.assert_true((select count(*)=0 from public.training_plan_email_sends),'claim and failed finish do not approve');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','release'
 )='released','definite failure permits new attempt');
select pg_temp.assert_true((select status='draft' and draft_approval_started_at is null from public.training_plans),'definite failure unlocks draft');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','claim'
 )='claimed','retry can claim');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','finish'
 )='sent','week one finishes');
select pg_temp.assert_true((select status='active' and draft_approval_started_at is null from public.training_plans),'first finish activates and unlocks plan');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',2,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','claim'
 )='claimed','active plan week two claims');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',2,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','claim'
 )='pending','an uncertain active-week delivery stays locked');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',3,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','claim'
 )='claimed','a pending week does not block other weeks');
select pg_temp.assert_true(public.change_training_week_delivery(
 '00000000-0000-4000-8000-000000000010',1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','claim'
 )='sent','existing sent history prevents resending');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=2 from public.training_plan_sessions),'runner sees only released week one workouts');
select pg_temp.assert_true((select count(plan_id)=0 from public.training_plan_week_deliveries),'runner cannot view delivery claims');
with changed as (update public.training_plan_sessions set status='completed' where week_number=1 returning id)
 select pg_temp.assert_true((select count(*)=2 from changed),'runner checks in to released workouts');
with changed as (update public.training_plan_sessions set status='completed' where week_number=2 returning id)
 select pg_temp.assert_true((select count(*)=0 from changed),'runner cannot check in to unapproved workouts');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true((select count(*)=0 from public.training_plan_sessions),'another runner cannot access the plan');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true((select count(plan_id)=2 from public.training_plan_week_deliveries),'coach sees pending weeks');
with changed as (update public.training_plan_sessions set coach_reply='Nice work' where week_number=1 returning id)
 select pg_temp.assert_true((select count(*)=2 from changed),'coach can reply to released workout check-ins');
rollback;
