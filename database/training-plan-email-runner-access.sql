create policy runner_view_approved_plan_weeks on public.training_plan_email_sends
  for select to authenticated
  using (exists (
    select 1 from public.training_plans p
    where p.id=plan_id and p.runner_id=(select auth.uid()) and p.status='active'
  ));
