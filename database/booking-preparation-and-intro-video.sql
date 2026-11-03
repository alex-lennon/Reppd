-- REPPD Website only. Adds booking prep clips and public athlete intro clips.
begin;

alter table public.bookings
  add column runner_clip_path text,
  add constraint bookings_runner_clip_path_owner_check check (
    runner_clip_path is null or (
      runner_id is not null and
      runner_clip_path like runner_id::text || '/' || id::text || '/%'
    )
  );

alter table public.athlete_profiles
  add column intro_video_path text,
  add constraint athlete_profiles_intro_video_path_owner_check check (
    intro_video_path is null or intro_video_path like athlete_id::text || '/%'
  );

grant update(runner_clip_path) on public.bookings to authenticated;
create policy runner_attach_own_clip on public.bookings
  for update to authenticated
  using (runner_id = (select auth.uid()) and status = 'confirmed' and starts_at > now())
  with check (runner_id = (select auth.uid()) and status = 'confirmed' and starts_at > now());

grant update(intro_video_path) on public.athlete_profiles to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values
  ('runner-clips', 'runner-clips', false, 52428800, array['video/mp4','video/quicktime']),
  ('athlete-intros', 'athlete-intros', true, 52428800, array['video/mp4','video/quicktime']);

create policy runner_clip_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'runner-clips' and
    (storage.foldername(name))[1] = (select auth.uid())::text and
    exists (
      select 1 from public.bookings b
      where b.id::text = (storage.foldername(name))[2]
        and b.runner_id = (select auth.uid())
        and b.status = 'confirmed'
        and b.starts_at > now()
    )
  );

create policy runner_clip_participant_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'runner-clips' and (
      (storage.foldername(name))[1] = (select auth.uid())::text or
      exists (
        select 1 from public.bookings b
        where b.id::text = (storage.foldername(name))[2]
          and b.runner_id::text = (storage.foldername(name))[1]
          and b.athlete_id = (select auth.uid())
          and b.runner_clip_path = name
          and b.status = 'confirmed'
          and b.payment_status = 'paid'
      )
    )
  );

create policy runner_clip_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'runner-clips' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy athlete_intro_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'athlete-intros' and
    (storage.foldername(name))[1] = (select auth.uid())::text and
    exists (
      select 1 from public.members m
      where m.id = (select auth.uid()) and m.role = 'athlete'
    )
  );

create policy athlete_intro_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'athlete-intros' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
