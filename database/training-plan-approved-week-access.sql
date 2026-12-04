-- Enforce week approval at the data layer, not just in the runner interface.
begin;

alter policy runner_view_approved_plan_weeks on public.training_plan_email_sends
  using (exists (
    select 1 from public.training_plans p
    where p.id = training_plan_email_sends.plan_id
      and p.runner_id = (select auth.uid()) and p.status in ('active', 'completed')
  ));

alter policy plan_session_participants on public.training_plan_sessions
  using (exists (
    select 1 from public.training_plans p
    where p.id = training_plan_sessions.plan_id and (
      p.coach_id = (select auth.uid()) or (
        p.runner_id = (select auth.uid()) and p.status in ('active', 'completed')
        and exists (
          select 1 from public.training_plan_email_sends e
          where e.plan_id = training_plan_sessions.plan_id
            and e.week_number = training_plan_sessions.week_number
        )
      )
    )
  ));

alter policy runner_checkin on public.training_plan_sessions
  using (exists (
    select 1 from public.training_plans p
    join public.training_plan_email_sends e on e.plan_id = p.id
    where p.id = training_plan_sessions.plan_id
      and e.week_number = training_plan_sessions.week_number
      and p.runner_id = (select auth.uid()) and p.status = 'active'
  ))
  with check (exists (
    select 1 from public.training_plans p
    join public.training_plan_email_sends e on e.plan_id = p.id
    where p.id = training_plan_sessions.plan_id
      and e.week_number = training_plan_sessions.week_number
      and p.runner_id = (select auth.uid()) and p.status = 'active'
  ));

commit;
