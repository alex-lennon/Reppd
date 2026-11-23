-- Adds optional athlete profile gallery photos, a profile video and runner prompts.
begin;

create or replace function private.profile_media_paths_owned(p_owner uuid, p_paths text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(path like p_owner::text || '/%' and length(path) <= 200), true)
  from unnest(coalesce(p_paths, '{}'::text[])) as items(path);
$$;
revoke all on function private.profile_media_paths_owned(uuid, text[]) from public, anon, authenticated;
grant execute on function private.profile_media_paths_owned(uuid, text[]) to authenticated;

alter table public.athlete_profiles
  add column if not exists ask_about text not null default '',
  add column if not exists gallery_paths text[] not null default '{}',
  add column if not exists profile_video_path text not null default '';

alter table public.athlete_profiles
  drop constraint if exists athlete_profiles_ask_about_length,
  add constraint athlete_profiles_ask_about_length check (length(ask_about) <= 1000),
  drop constraint if exists athlete_profiles_gallery_paths_check,
  add constraint athlete_profiles_gallery_paths_check check (
    cardinality(gallery_paths) <= 5 and private.profile_media_paths_owned(athlete_id, gallery_paths)
  ),
  drop constraint if exists athlete_profiles_profile_video_path_check,
  add constraint athlete_profiles_profile_video_path_check check (
    profile_video_path = '' or (profile_video_path like athlete_id::text || '/%' and length(profile_video_path) <= 200)
  );

grant insert(athlete_id,display_name,bio,location,headline,events,achievements,photo_path,ask_about,gallery_paths,profile_video_path),
  update(display_name,bio,location,headline,events,achievements,photo_path,ask_about,gallery_paths,profile_video_path)
  on public.athlete_profiles to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('athlete-profile-videos', 'athlete-profile-videos', false, 52428800, array['video/mp4','video/quicktime'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

update storage.buckets
set file_size_limit = 10485760
where id = 'athlete-photos';

drop policy if exists photo_published on storage.objects;
create policy photo_published on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'athlete-photos'
    and exists (
      select 1 from public.athlete_profiles p
      where (p.photo_path = name or name = any(p.gallery_paths))
        and p.status = 'approved'
        and p.is_published
    )
  );

drop policy if exists athlete_profile_video_upload on storage.objects;
create policy athlete_profile_video_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'athlete-profile-videos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.members m
      where m.id = (select auth.uid()) and m.role = 'athlete'
    )
  );

drop policy if exists athlete_profile_video_owner on storage.objects;
create policy athlete_profile_video_owner on storage.objects
  for select to authenticated
  using (
    bucket_id = 'athlete-profile-videos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );

drop policy if exists athlete_profile_video_published on storage.objects;
create policy athlete_profile_video_published on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'athlete-profile-videos'
    and exists (
      select 1 from public.athlete_profiles p
      where p.profile_video_path = name
        and p.status = 'approved'
        and p.is_published
    )
  );

commit;
