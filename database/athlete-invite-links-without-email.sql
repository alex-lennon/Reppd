begin;

-- New invites can be unassigned. Existing email-bound invites stay bound.
alter table public.athlete_invite_links alter column invited_email drop not null;

-- Only a trusted server may supply the user ID and confirmed email, obtained via
-- Supabase Auth getUser(), never a client-submitted account identifier or email.
create or replace function public.redeem_athlete_invite_link(
  p_token_hash text, p_member_id uuid, p_confirmed_email text
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_invite public.athlete_invite_links%rowtype;
  v_member public.members%rowtype;
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  select * into v_invite from public.athlete_invite_links
  where token_hash = p_token_hash
  for update;
  if not found or v_invite.redeemed_at is not null or v_invite.expires_at <= clock_timestamp() then
    return 'unavailable';
  end if;
  if nullif(btrim(p_confirmed_email), '') is null then return 'unavailable'; end if;
  if v_invite.invited_email is not null
    and v_invite.invited_email is distinct from lower(btrim(p_confirmed_email)) then
    return 'wrong_account';
  end if;

  select * into v_member from public.members where id = p_member_id for update;
  if not found then return 'unavailable'; end if;
  if v_member.role not in ('runner', 'athlete') then return 'unavailable'; end if;
  -- An existing athlete cannot use up an unassigned link.
  if v_member.role = 'athlete' and v_invite.invited_email is null then
    return 'already_athlete';
  end if;
  if v_member.date_of_birth is null or btrim(v_member.full_name) = '' then
    return 'needs_profile';
  end if;
  if v_member.date_of_birth > (v_today - interval '13 years')::date
    or v_member.date_of_birth < (v_today - interval '120 years')::date then
    return 'ineligible';
  end if;

  update public.members set role = 'athlete' where id = p_member_id and role = 'runner';
  update public.athlete_invite_links set redeemed_at = clock_timestamp(), redeemed_by = p_member_id
  where token_hash = p_token_hash;
  return case when v_member.role = 'athlete' then 'already_athlete' else 'redeemed' end;
end;
$$;
revoke all on function public.redeem_athlete_invite_link(text, uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_athlete_invite_link(text, uuid, text) to service_role;

commit;
