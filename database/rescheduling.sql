-- Mutual approval for changing a paid, confirmed booking time.
begin;

alter table public.bookings
  add column if not exists reschedule_starts_at timestamptz,
  add column if not exists reschedule_ends_at timestamptz,
  add column if not exists reschedule_requested_by uuid references public.members(id) on delete set null,
  add column if not exists reschedule_requested_at timestamptz;

create or replace function public.request_booking_reschedule(p_booking uuid, p_start timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
declare finish timestamptz;
declare participant uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from public.bookings
    where id=p_booking and auth.uid() in (runner_id,athlete_id) for update;
  if not found or b.status <> 'confirmed' or b.payment_status <> 'paid'
    or b.starts_at <= now() then raise exception 'This booking cannot be rescheduled'; end if;
  if b.reschedule_requested_by is not null then raise exception 'A reschedule request is already awaiting a response'; end if;
  if p_start = b.starts_at then raise exception 'Choose a different time'; end if;

  for participant in select x from unnest(array[b.athlete_id,b.runner_id]) x order by x loop
    perform pg_advisory_xact_lock(hashtextextended(participant::text,1));
  end loop;

  select a.ends_at into finish from public.available_slots(
    b.session_id,(p_start at time zone 'Europe/London')::date,1
  ) a where a.starts_at=p_start;
  if finish is null then raise exception 'That time is unavailable. Choose another time from the athlete’s availability'; end if;
  update public.bookings set reschedule_starts_at=p_start,
    reschedule_ends_at=finish,reschedule_requested_by=auth.uid(),reschedule_requested_at=now()
    where id=b.id;
end; $$;

create or replace function public.respond_booking_reschedule(p_booking uuid, p_accept boolean)
returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
declare participant uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into b from public.bookings
    where id=p_booking and auth.uid() in (runner_id,athlete_id) for update;
  if not found or b.status <> 'confirmed' or b.starts_at <= now()
    or b.reschedule_requested_by is null then raise exception 'There is no active reschedule request'; end if;
  if b.reschedule_requested_by=auth.uid() then raise exception 'The other participant must respond to this request'; end if;

  if p_accept then
    for participant in select x from unnest(array[b.athlete_id,b.runner_id]) x order by x loop
      perform pg_advisory_xact_lock(hashtextextended(participant::text,1));
    end loop;
    update public.bookings set starts_at=b.reschedule_starts_at,ends_at=b.reschedule_ends_at,
      reschedule_starts_at=null,reschedule_ends_at=null,reschedule_requested_by=null,reschedule_requested_at=null
      where id=b.id;
  else
    update public.bookings set reschedule_starts_at=null,reschedule_ends_at=null,
      reschedule_requested_by=null,reschedule_requested_at=null where id=b.id;
  end if;
end; $$;

revoke all on function public.request_booking_reschedule(uuid,timestamptz),
  public.respond_booking_reschedule(uuid,boolean) from public,anon,authenticated;
grant execute on function public.request_booking_reschedule(uuid,timestamptz),
  public.respond_booking_reschedule(uuid,boolean) to authenticated;

commit;
