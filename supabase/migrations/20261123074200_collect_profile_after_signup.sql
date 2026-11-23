begin;

-- New accounts start without personal profile details. The authenticated user
-- supplies these on the separate post-signup setup page.
create or replace function private.create_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.members(id) values (new.id);
  return new;
end;
$$;

create or replace function public.complete_my_profile(
  p_full_name text,
  p_birth_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name, ''));
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  if v_user is null then raise exception 'Sign in to complete your account'; end if;
  if length(v_name) not between 1 and 100 then raise exception 'Enter your name'; end if;
  if p_birth_date is null or p_birth_date > v_today
     or p_birth_date > (v_today - interval '13 years')::date
     or p_birth_date < (v_today - interval '120 years')::date then
    raise exception 'Enter a valid date of birth. You must be at least 13';
  end if;

  update public.members
  set full_name = v_name,
      date_of_birth = p_birth_date
  where id = v_user
    and (date_of_birth is null or date_of_birth = p_birth_date);
  if not found then raise exception 'A different birth date is already saved on your account'; end if;
end;
$$;
revoke all on function public.complete_my_profile(text, date) from public, anon, authenticated;
grant execute on function public.complete_my_profile(text, date) to authenticated;

commit;
