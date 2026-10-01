-- New reservations are confirmed immediately. Athletes can still cancel or decline.
begin;

alter table public.bookings alter column status set default 'confirmed';

create or replace function public.reserve_session(p_session uuid,p_start timestamptz,p_notes text default '',p_expected_price integer default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.session_types; p public.athlete_profiles; finish timestamptz; result uuid; participant uuid;
begin
 if auth.uid() is null then raise exception 'Sign in to reserve a session'; end if;
 select * into s from public.session_types where id=p_session for share;
 if not found or s.athlete_id=auth.uid() then raise exception 'Choose another athlete'; end if;
 for participant in select x from unnest(array[s.athlete_id,auth.uid()]) x order by x loop
  perform pg_advisory_xact_lock(hashtextextended(participant::text,1));
 end loop;
 select * into p from public.athlete_profiles where athlete_id=s.athlete_id and status='approved' for share;
 if not found then raise exception 'This athlete is not accepting reservations'; end if;
 if s.price_pence is distinct from p_expected_price then raise exception 'The price changed. Refresh and review the session'; end if;
 select a.ends_at into finish from public.available_slots(p_session,(p_start at time zone 'Europe/London')::date,1) a where a.starts_at=p_start;
 if finish is null then raise exception 'That time is no longer available. Choose another'; end if;
 if exists(select 1 from public.bookings b where auth.uid() in (b.athlete_id,b.runner_id) and b.status in ('requested','confirmed') and tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(p_start,finish,'[)')) then raise exception 'You already have a reservation at that time'; end if;
 insert into public.bookings(athlete_id,runner_id,session_id,starts_at,ends_at,title,price_pence,athlete_name,runner_name,notes,status)
 values(s.athlete_id,auth.uid(),s.id,p_start,finish,s.title,s.price_pence,p.display_name,(select full_name from public.members where id=auth.uid()),coalesce(p_notes,''),'confirmed') returning id into result;
 return result;
end; $$;

create or replace function public.change_booking(p_booking uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select * into b from public.bookings where id=p_booking and auth.uid() in (athlete_id,runner_id) for update;
 if not found or b.starts_at<=now() then raise exception 'Reservation cannot be changed'; end if;
 if not ((p_status='cancelled' and b.status in ('requested','confirmed')) or (auth.uid()=b.athlete_id and b.status in ('requested','confirmed') and p_status in ('confirmed','declined'))) then raise exception 'Invalid reservation change'; end if;
 update public.bookings set status=p_status where id=b.id;
end; $$;

commit;
