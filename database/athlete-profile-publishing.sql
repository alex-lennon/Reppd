-- Let an approved athlete choose whether their profile is currently visible.
begin;

alter table public.athlete_profiles
  add column if not exists is_published boolean not null default true;

update public.athlete_profiles
set is_published = false
where status <> 'approved';

grant update(is_published) on public.athlete_profiles to authenticated;

drop policy if exists published_profiles on public.athlete_profiles;
create policy published_profiles on public.athlete_profiles
  for select to anon, authenticated
  using (status = 'approved' and is_published);

drop policy if exists photo_published on storage.objects;
create policy photo_published on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'athlete-photos'
    and exists (
      select 1 from public.athlete_profiles p
      where p.photo_path = name
        and p.status = 'approved'
        and p.is_published
    )
  );

drop policy if exists public_sessions on public.session_types;
create policy public_sessions on public.session_types
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.athlete_profiles p
      where p.athlete_id = session_types.athlete_id
        and p.status = 'approved'
        and p.is_published
    )
  );

commit;
