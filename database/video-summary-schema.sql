-- Video rooms and post-call notes. Apply after stripe-payments-schema.sql.
begin;

alter table public.bookings
  add column if not exists athlete_response_deadline timestamptz,
  add column if not exists video_room_name text,
  add column if not exists video_room_url text,
  add column if not exists summary_transcript text,
  add column if not exists summary_notes text,
  add column if not exists summary_status text not null default 'not_started',
  add column if not exists summary_generated_at timestamptz,
  add column if not exists athlete_transcription_consent boolean not null default false,
  add column if not exists runner_transcription_consent boolean not null default false;

create unique index if not exists bookings_video_room_name_key
  on public.bookings(video_room_name)
  where video_room_name is not null;

do $$ begin
  alter table public.bookings add constraint bookings_summary_status_check
    check (summary_status in ('not_started','processing','ready','failed'));
exception when duplicate_object then null;
end $$;

update public.bookings
set athlete_response_deadline = created_at + interval '48 hours'
where athlete_response_deadline is null;

commit;
