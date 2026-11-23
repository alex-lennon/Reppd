begin;

alter table public.members alter column role set default 'athlete';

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
    'athlete'
  );
  return new;
end;
$$;

commit;
