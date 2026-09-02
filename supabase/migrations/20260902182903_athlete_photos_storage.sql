-- Public storage bucket for athlete profile photos.
-- Objects are stored at "<athlete auth uid>/<filename>" so ownership can be
-- checked from the path itself.

insert into storage.buckets (id, name, public)
values ('athlete-photos', 'athlete-photos', true)
on conflict (id) do nothing;

create policy athlete_photos_public_read
  on storage.objects for select
  to public
  using (bucket_id = 'athlete-photos');

create policy athlete_photos_owner_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'athlete-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy athlete_photos_owner_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'athlete-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'athlete-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy athlete_photos_owner_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'athlete-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
