-- Once an athlete has been accepted into the platform, their profile is public.
-- Profile edits are published immediately and do not return the profile to draft.
begin;

alter table public.athlete_profiles
  alter column status set default 'approved';

update public.athlete_profiles
set status = 'approved', updated_at = now()
where status in ('draft', 'pending');

create or replace function private.profile_edit()
returns trigger
language plpgsql
set search_path=''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

commit;
