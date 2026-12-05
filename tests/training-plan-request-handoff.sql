-- Isolated PostgreSQL fixture only.
begin;
create function pg_temp.assert_true(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Failed: %', label; end if;
end; $$;
insert into public.members(id,role) values
 ('00000000-0000-4000-8000-000000000001','athlete'),
 ('00000000-0000-4000-8000-000000000002','runner'),
 ('00000000-0000-4000-8000-000000000003','athlete');
grant select on public.members to authenticated;

insert into public.training_plan_requests(id,runner_id,athlete_id,runner_name,athlete_name,offer_key,offer_name,duration_weeks,price_pence,status)
select ('00000000-0000-4000-8000-0000000000'||n)::uuid,
 '00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',
 'Fixture runner','Fixture coach',('00000000-0000-4000-8000-0000000000'||n),'Fixture plan',8,6000,
 case when n = 14 then 'pending' else 'accepted' end
 from generate_series(11,14) as g(n);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.training_plans(coach_id,runner_id,title,duration_weeks,status)
values(auth.uid(),'00000000-0000-4000-8000-000000000002','Legacy draft',3,'draft');

select pg_temp.assert_true(public.save_training_plan_from_request('00000000-0000-4000-8000-000000000011',
 'Linked draft',8,'2026-12-07',28,'[{"week_number":1,"day_of_week":0,"time_of_day":"AM","title":"Easy","details":""}]') is not null,
 'accepted request creates a draft and workout');
select pg_temp.assert_true(public.save_training_plan_from_request('00000000-0000-4000-8000-000000000011',
 'Stale retry',8,'2026-12-07',28,'[]') =
 (select id from public.training_plans where title='Linked draft'),
 'repeated save resumes the same draft');
select pg_temp.assert_true((select count(*)=1 from public.training_plan_sessions),'retry does not overwrite workouts');
select pg_temp.assert_true((select count(*)=1 from public.training_plans where request_id is null),'legacy plan remains untouched');
select pg_temp.assert_true(public.save_training_plan_from_request('00000000-0000-4000-8000-000000000012',
 'Second linked draft',8,'2026-12-07',28,'[]') is not null,
 'another request by the same runner can have its own plan');
select pg_temp.assert_true((select count(*)=2 from public.training_plans where request_id is not null),'the two requests are distinct');
select pg_temp.assert_true(public.save_training_plan_from_request('00000000-0000-4000-8000-000000000014',
 'Pending request',8,'2026-12-07',28,'[]') is null,'pending requests do not create drafts');
do $$begin
  perform public.save_training_plan_from_request('00000000-0000-4000-8000-000000000013',
    'Bad workout',8,'2026-12-07',28,'[{"week_number":1,"day_of_week":7,"time_of_day":"AM","title":"Easy","details":""}]');
  raise exception 'Expected workout constraint failure';
exception when check_violation then null;
end;$$;
select pg_temp.assert_true((select count(*)=0 from public.training_plans where title='Bad workout'),'bad workouts roll back the draft');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
select pg_temp.assert_true(public.save_training_plan_from_request('00000000-0000-4000-8000-000000000011',
 'Another coach',8,'2026-12-07',28,'[]') is null,'other coach is not a participant');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select pg_temp.assert_true((select count(*)=0 from public.training_plans),'linked drafts stay private until approval');

set local role service_role;
select pg_temp.assert_true(public.change_training_week_delivery(
 (select id from public.training_plans where request_id='00000000-0000-4000-8000-000000000011'),1,
 '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000051','claim'
 )='claimed','coach can start sharing the linked draft');
select pg_temp.assert_true(public.change_training_week_delivery(
 (select id from public.training_plans where request_id='00000000-0000-4000-8000-000000000011'),1,
 '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000051','finish'
 )='sent','linked draft activates after week one');
set local role authenticated;
select pg_temp.assert_true((select count(*)=1 from public.training_plans where status='active'
 and request_id='00000000-0000-4000-8000-000000000011'),'runner sees the active plan after approval');
select pg_temp.assert_true((select count(*)=1 from public.training_plan_sessions),'runner sees the linked plan’s approved workout');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select pg_temp.assert_true(public.save_training_plan_from_request('00000000-0000-4000-8000-000000000011',
 'Stale save after publishing',8,'2026-12-07',28,'[]') =
 (select id from public.training_plans where status='active' and title='Linked draft'),
 'stale saved request still finds its linked active plan');
rollback;
