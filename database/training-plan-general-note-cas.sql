-- Development candidate: compare and replace an active plan's general note
-- without placing the previous private note in a Data API query string.
begin;
create or replace function public.save_training_plan_coach_note(
  p_plan_id uuid, p_coach_id uuid, p_runner_id uuid, p_previous text, p_note text
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_plan_id is null or p_coach_id is null or p_runner_id is null
    or (select auth.uid()) is distinct from p_coach_id
    or p_previous is null or p_note is null
    or length(p_previous)>2000 or length(p_note)>2000
  then return false; end if;
  update public.training_plans p set coach_notes=p_note
  where p.id=p_plan_id and p.coach_id=p_coach_id and p.runner_id=p_runner_id
    and p.status='active' and p.coach_notes=p_previous
    and exists(select 1 from public.members m where m.id=p_coach_id and m.role='athlete');
  return found;
end;
$$;
revoke all on function public.save_training_plan_coach_note(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.save_training_plan_coach_note(uuid,uuid,uuid,text,text) to authenticated;
commit;
