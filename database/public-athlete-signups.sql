-- Make all newly created accounts athlete accounts by default.
-- The role is assigned by this trusted auth trigger, never from user metadata.
alter table public.members alter column role set default 'athlete';

create or replace function private.create_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.members(id, full_name, date_of_birth, role)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100),
    case when new.raw_user_meta_data->>'birth_date' ~ '^\d{4}-\d{2}-\d{2}$'
      then (new.raw_user_meta_data->>'birth_date')::date else null end,
    'athlete'
  );
  return new;
end;
$$;
