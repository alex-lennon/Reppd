-- Candidate only: atomic current-role and pending-request decision for the mobile API.
-- The API verifies the bearer before passing its user ID; no client can execute this.
begin;
create or replace function public.respond_mobile_coach_training_request(
  p_coach_id uuid, p_request_id uuid, p_runner_id uuid, p_offer_name text,
  p_requested_weeks integer, p_price_pence integer, p_decision text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_role text;
begin
  if p_coach_id is null or p_request_id is null or p_runner_id is null
    or p_coach_id = p_runner_id or p_offer_name is null
    or length(btrim(p_offer_name)) not between 1 and 80
    or length(p_offer_name) > 80
    or (p_requested_weeks is not null and p_requested_weeks not between 1 and 52)
    or p_price_pence is null or p_price_pence not between 1 and 999999
    or p_decision is null or p_decision not in ('accepted','declined')
  then return false; end if;

  -- A role change or deletion must serialize with this operation. A service
  -- role-only, invoker function avoids exposing table UPDATE to app clients.
  select m.role::text into v_role from public.members m
    where m.id = p_coach_id for share;
  if v_role is distinct from 'athlete' then return false; end if;

  update public.training_plan_requests r set status = p_decision
    where r.id = p_request_id and r.athlete_id = p_coach_id
      and r.runner_id = p_runner_id and r.status = 'pending'
      and r.offer_name = p_offer_name
      and r.duration_weeks is not distinct from p_requested_weeks
      and r.price_pence = p_price_pence;
  return found;
end;
$$;
revoke all on function public.respond_mobile_coach_training_request(uuid,uuid,uuid,text,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.respond_mobile_coach_training_request(uuid,uuid,uuid,text,integer,integer,text)
  to service_role;
commit;
