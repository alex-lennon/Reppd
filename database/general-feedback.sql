-- Private feedback submitted by signed-in Reppd account holders.
begin;

create table public.reppd_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.members(id) on delete cascade,
  message text not null check (length(trim(message)) between 5 and 2000),
  created_at timestamptz not null default now()
);

create index reppd_feedback_created_at_idx
  on public.reppd_feedback (created_at desc);

alter table public.reppd_feedback enable row level security;
revoke all on public.reppd_feedback from public, anon, authenticated;
grant insert(user_id, message), select on public.reppd_feedback to authenticated;

create policy reppd_feedback_submit on public.reppd_feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy reppd_feedback_admin_read on public.reppd_feedback
  for select to authenticated
  using ((select private.is_admin()));

commit;
