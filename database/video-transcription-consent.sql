-- Both participants must opt in before a booked call can be transcribed.
begin;
alter table public.bookings
  add column if not exists athlete_transcription_consent boolean not null default false,
  add column if not exists runner_transcription_consent boolean not null default false;
commit;
