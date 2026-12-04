begin;

-- New public auth users are buyers, regardless of client metadata. Keep the
-- age check for older clients that include a birth date, and leave existing
-- accounts alone. Preserve confirmed, server-issued legacy invitations.
create or replace function private.create_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_birth_date date;
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  if new.raw_user_meta_data ? 'birth_date' then
    begin
      v_birth_date := (new.raw_user_meta_data ->> 'birth_date')::date;
    exception when others then
      raise exception 'Enter a valid date of birth';
    end;
    if v_birth_date > v_today or v_birth_date > (v_today - interval '13 years')::date then
      raise exception 'You must be at least 13 to create an account';
    end if;
  end if;
  insert into public.members(id, full_name, date_of_birth, role)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100),
    v_birth_date,
    case when new.invited_at is not null and new.email_confirmed_at is not null
      then 'athlete' else 'runner' end
  );
  return new;
end;
$$;

-- Auth Admin's legacy email invite writes invited_at after INSERT. On its
-- later verified-email transition, preserve that pathway without allowing an
-- ordinary signup or client-supplied metadata to choose the athlete role.
create or replace function private.complete_legacy_athlete_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invited_at is not null and new.email_confirmed_at is not null
    and old.email_confirmed_at is null then
    update public.members set role = 'athlete' where id = new.id and role = 'runner';
  end if;
  return new;
end;
$$;
revoke all on function private.complete_legacy_athlete_invite() from public, anon, authenticated;
drop trigger if exists complete_reppd_legacy_athlete_invite on auth.users;
create trigger complete_reppd_legacy_athlete_invite
  after update of invited_at, email_confirmed_at on auth.users
  for each row execute function private.complete_legacy_athlete_invite();

create table if not exists public.athlete_invite_links (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_email text not null check (
    invited_email = lower(btrim(invited_email)) and length(invited_email) between 3 and 254
  ),
  created_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  redeemed_at timestamptz,
  redeemed_by uuid references public.members(id) on delete set null,
  check (expires_at > created_at)
);
create index if not exists athlete_invite_links_created_at_idx
  on public.athlete_invite_links (created_at desc);
create index if not exists athlete_invite_links_creator_idx
  on public.athlete_invite_links (created_by);
create index if not exists athlete_invite_links_redeemer_idx
  on public.athlete_invite_links (redeemed_by);
alter table public.athlete_invite_links enable row level security;
revoke all on public.athlete_invite_links from public, anon, authenticated;
grant select, insert, update on public.athlete_invite_links to service_role;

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
  if v_invite.invited_email is distinct from lower(btrim(p_confirmed_email)) then
    return 'wrong_account';
  end if;

  select * into v_member from public.members where id = p_member_id for update;
  if not found then return 'unavailable'; end if;
  if v_member.role not in ('runner', 'athlete') then return 'unavailable'; end if;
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
