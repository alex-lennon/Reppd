-- Make all newly created accounts athlete accounts by default.
-- The role is assigned by this trusted auth trigger, never from user metadata.
create or replace function private.create_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.members(id, full_name, role)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100),
    'athlete'
  );
  return new;
end;
$$;
