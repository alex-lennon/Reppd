-- Private runner profile details, readable by the owner and athletes with an
-- upcoming paid session together. Kept separate from members to limit exposure.
begin;

create table public.runner_profiles (
  runner_id uuid primary key references public.members(id) on delete cascade,
  age smallint check (age between 1 and 120),
  running_stats text not null default '' check (length(running_stats) <= 1000),
  learning_goals text not null default '' check (length(learning_goals) <= 1000),
  interests text not null default '' check (length(interests) <= 1000),
  photo_path text not null default '' check (length(photo_path) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.runner_profiles enable row level security;
revoke all on public.runner_profiles from anon, authenticated;
grant select, insert, update on public.runner_profiles to authenticated;

create policy runner_profile_read on public.runner_profiles
  for select to authenticated
  using (
    runner_id = (select auth.uid())
    or exists (
      select 1 from public.bookings b
      where b.runner_id = runner_profiles.runner_id
        and b.athlete_id = (select auth.uid())
        and b.status = 'confirmed'
        and b.payment_status = 'paid'
        and b.starts_at > now()
    )
  );

create policy runner_profile_insert on public.runner_profiles
  for insert to authenticated
  with check (
    runner_id = (select auth.uid())
    and exists (select 1 from public.members where id = (select auth.uid()) and role = 'runner')
  );

create policy runner_profile_update on public.runner_profiles
  for update to authenticated
  using (runner_id = (select auth.uid()))
  with check (
    runner_id = (select auth.uid())
    and exists (select 1 from public.members where id = (select auth.uid()) and role = 'runner')
  );

create policy runner_photo_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'athlete-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.members where id = (select auth.uid()) and role = 'runner')
  );

create policy athlete_reads_upcoming_runner_photo on storage.objects
  for select to authenticated
  using (
    bucket_id = 'athlete-photos'
    and exists (
      select 1 from public.runner_profiles p
      join public.bookings b on b.runner_id = p.runner_id
      where p.photo_path = name
        and b.athlete_id = (select auth.uid())
        and b.status = 'confirmed'
        and b.payment_status = 'paid'
        and b.starts_at > now()
    )
  );

commit;
