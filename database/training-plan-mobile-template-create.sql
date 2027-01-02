-- Development candidate only. Create one private reusable template atomically.
-- A client-generated random UUID binds retries to the same reviewed snapshot.
-- Never replace or delete any existing plan or session.
begin;
create or replace function public.create_mobile_private_template(
  p_coach_id uuid, p_template_id uuid, p_title text, p_weeks integer,
  p_starts_on date, p_sessions jsonb, p_create boolean
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_role text;
  v_plan public.training_plans%rowtype;
  v_expected jsonb;
  v_actual jsonb;
  v_inserted uuid;
begin
  if p_coach_id is null or (select auth.uid()) is distinct from p_coach_id
    or coalesce((select auth.jwt())->>'is_anonymous','false') = 'true' then return 'forbidden'; end if;
  if p_template_id is null or p_create is null
    or p_title is null or length(p_title) not between 1 and 120 or p_title <> btrim(p_title)
    or p_weeks is null or p_weeks not between 1 and 52
    or p_starts_on is null or extract(isodow from p_starts_on) <> 1
    or jsonb_typeof(p_sessions) is distinct from 'array'
  then return 'invalid'; end if;
  if jsonb_array_length(p_sessions) > 728 then return 'invalid'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_sessions) e(s)
    where jsonb_typeof(s) is distinct from 'object'
  ) then return 'invalid'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_sessions) e(s)
    where (s - array['week_number','day_of_week','time_of_day','title','details']) <> '{}'::jsonb
      or jsonb_typeof(s->'week_number') is distinct from 'number'
      or coalesce(s->>'week_number','') !~ '^[0-9]{1,2}$'
      or jsonb_typeof(s->'day_of_week') is distinct from 'number'
      or coalesce(s->>'day_of_week','') !~ '^[0-6]$'
      or jsonb_typeof(s->'time_of_day') is distinct from 'string'
      or coalesce(s->>'time_of_day','') not in ('AM','PM')
      or jsonb_typeof(s->'title') is distinct from 'string'
      or length(btrim(s->>'title')) not between 1 and 120
      or length(s->>'title') > 120
      or jsonb_typeof(s->'details') is distinct from 'string'
      or length(s->>'details') > 2000
  ) then return 'invalid'; end if;
  if exists (select 1 from jsonb_to_recordset(p_sessions) s(week_number integer)
    where s.week_number not between 1 and p_weeks)
    or exists (select 1 from jsonb_to_recordset(p_sessions) s(week_number integer,day_of_week integer,time_of_day text)
      group by s.week_number,s.day_of_week,s.time_of_day having count(*)>1)
  then return 'invalid'; end if;

  -- Use the verified coach's token, not the service role: the existing
  -- workout trigger requires auth.uid() to be the plan coach.
  select m.role::text into v_role from public.members m where m.id=p_coach_id for share;
  if v_role is distinct from 'athlete' then return 'forbidden'; end if;

  select coalesce(jsonb_agg(s order by (s->>'week_number')::int,(s->>'day_of_week')::int,s->>'time_of_day'),'[]'::jsonb)
    into v_expected from jsonb_array_elements(p_sessions) e(s);

  if p_create then
    insert into public.training_plans(id,coach_id,runner_id,title,duration_weeks,starts_on,support_days,status)
      values(p_template_id,p_coach_id,null,p_title,p_weeks,p_starts_on,0,'template')
      on conflict(id) do nothing returning id into v_inserted;
    if v_inserted is not null then
      insert into public.training_plan_sessions(plan_id,week_number,day_of_week,time_of_day,title,details)
        select p_template_id,s.week_number,s.day_of_week,s.time_of_day,s.title,s.details
        from jsonb_to_recordset(p_sessions) s(week_number integer,day_of_week integer,time_of_day text,title text,details text);
      return 'saved';
    end if;
  end if;
  -- Inspect an exact owned template without creating anything. On reuse of an
  -- ID, reconcile only the unchanged private snapshot; no overwrite or delete.
  select p.* into v_plan from public.training_plans p where p.id=p_template_id and p.coach_id=p_coach_id for share;
  if not found then return case when p_create then 'conflict' else 'missing' end; end if;
  if v_plan.status <> 'template' or v_plan.runner_id is not null or v_plan.request_id is not null
    or v_plan.source_plan_id is not null or v_plan.support_days <> 0 or v_plan.weekly_email_enabled
    or v_plan.weekly_email_day_of_week is not null or v_plan.weekly_email_hour is not null
    or v_plan.weekly_email_week_key <> '' or v_plan.coach_notes <> '' or v_plan.draft_revision <> 0
    or v_plan.draft_approval_started_at is not null or v_plan.title is distinct from p_title
    or v_plan.duration_weeks is distinct from p_weeks or v_plan.starts_on is distinct from p_starts_on
  then return 'conflict'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('week_number',w.week_number,'day_of_week',w.day_of_week,
    'time_of_day',w.time_of_day,'title',w.title,'details',w.details)
    order by w.week_number,w.day_of_week,w.time_of_day),'[]'::jsonb) into v_actual
    from public.training_plan_sessions w where w.plan_id=p_template_id;
  if v_expected is distinct from v_actual or exists (
    select 1 from public.training_plan_sessions w where w.plan_id=p_template_id
      and (w.status <> 'planned' or w.runner_note <> '' or w.coach_reply <> ''
        or w.actual_distance_km is not null or w.actual_duration_minutes is not null or w.actual_pace <> '')
  ) then return 'conflict'; end if;
  return 'saved';
end;
$$;
revoke all on function public.create_mobile_private_template(uuid,uuid,text,integer,date,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.create_mobile_private_template(uuid,uuid,text,integer,date,jsonb,boolean) to authenticated;
commit;
