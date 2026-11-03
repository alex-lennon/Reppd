-- REPPD Website only. Additive profile and reservation milestone.
begin;
create extension if not exists btree_gist with schema extensions;
create table private.booking_settings (
 id boolean primary key default true check (id),
 minimum_notice interval not null default interval '24 hours'
);
insert into private.booking_settings(id,minimum_notice) values(true,interval '24 hours');
revoke all on private.booking_settings from public,anon,authenticated;
create function private.booking_minimum_notice() returns interval language sql stable security definer set search_path='' as $$
 select coalesce((select minimum_notice from private.booking_settings where id=true),interval '24 hours');
$$;
revoke all on function private.booking_minimum_notice() from public,anon,authenticated;
create table public.site_admins (user_id uuid primary key references public.members(id));
alter table public.site_admins enable row level security;
revoke all on public.site_admins from anon, authenticated;
grant select on public.site_admins to authenticated;
create policy own_admin on public.site_admins for select to authenticated using (user_id=(select auth.uid()));
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.site_admins where user_id=auth.uid());
$$;
revoke all on function private.is_admin() from public,anon;
grant usage on schema private to anon,authenticated;
grant execute on function private.is_admin() to authenticated;
create policy admin_members on public.members for select to authenticated using ((select private.is_admin()));

create table public.athlete_profiles (
 athlete_id uuid primary key references public.members(id),
 slug text not null unique default gen_random_uuid()::text check(slug ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
 display_name text not null check(length(trim(display_name)) between 1 and 100),
 bio text not null default '' check(length(bio)<=2000),
 location text not null default '' check(length(location)<=100),
 headline text not null default '' check(length(headline)<=160),
 events text[] not null default '{}' check(cardinality(events)<=4 and events <@ array['800m & 1500m','5K & 10K','Cross country','Half & marathon','800m','1500m','3000m','5K','10K','Half marathon','Marathon']),
 achievements text[] not null default '{}' check(cardinality(achievements)<=10 and length(array_to_string(achievements,''))<=2000),
 photo_path text not null default '' check(length(photo_path)<=200 and (photo_path='' or photo_path like athlete_id::text || '/%')),
 status text not null default 'approved' check(status in ('draft','pending','approved')),
 updated_at timestamptz not null default now()
);
alter table public.athlete_profiles enable row level security;
revoke all on public.athlete_profiles from anon,authenticated;
grant select on public.athlete_profiles to anon,authenticated;
grant insert(athlete_id,display_name,bio,location,headline,events,achievements,photo_path), update(display_name,bio,location,headline,events,achievements,photo_path) on public.athlete_profiles to authenticated;
create policy published_profiles on public.athlete_profiles for select to anon,authenticated using(status='approved');
create policy own_profiles on public.athlete_profiles for all to authenticated
 using(athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'))
 with check(athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'));
create policy admin_profiles on public.athlete_profiles for select to authenticated using((select private.is_admin()));
create function private.profile_edit() returns trigger language plpgsql set search_path='' as $$
begin
 new.updated_at:=now(); return new;
end; $$;
revoke all on function private.profile_edit() from public,anon,authenticated;
create trigger profile_edit before update on public.athlete_profiles for each row execute function private.profile_edit();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('athlete-photos','athlete-photos',false,null,array['image/jpeg','image/png','image/webp']);
create policy photo_upload on storage.objects for insert to authenticated with check(bucket_id='athlete-photos' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'));
create policy photo_owner on storage.objects for select to authenticated using(bucket_id='athlete-photos' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select private.is_admin())));
create policy photo_published on storage.objects for select to anon,authenticated using(bucket_id='athlete-photos' and exists(select 1 from public.athlete_profiles p where p.photo_path=name and p.status='approved'));

create function public.submit_athlete_profile() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 update public.athlete_profiles set status='pending' where athlete_id=auth.uid() and status='draft' and length(trim(bio))>0 and length(trim(location))>0 and cardinality(events)>0 and cardinality(achievements)>0 and photo_path<>'' and exists(select 1 from storage.objects o where o.bucket_id='athlete-photos' and o.name=photo_path);
 if not found then raise exception 'Complete your profile and photo before submitting'; end if;
end; $$;
create function public.review_athlete(p_athlete uuid,p_approve boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_admin() then raise exception 'Owner access required'; end if;
 update public.athlete_profiles set status=case when p_approve then 'approved' else 'draft' end where athlete_id=p_athlete and (not p_approve or status='pending');
 if not found then raise exception 'Profile changed. Refresh before reviewing'; end if;
end; $$;
create function public.enable_athlete(p_member uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_admin() then raise exception 'Owner access required'; end if;
 update public.members set role='athlete' where id=p_member;
 if not found then raise exception 'Account not found'; end if;
end; $$;
revoke all on function public.submit_athlete_profile(),public.review_athlete(uuid,boolean),public.enable_athlete(uuid) from public,anon;
grant execute on function public.submit_athlete_profile(),public.review_athlete(uuid,boolean),public.enable_athlete(uuid) to authenticated;

grant select on public.session_types to anon;
grant update(title,description,minutes,price_pence) on public.session_types to authenticated;
create policy public_sessions on public.session_types for select to anon,authenticated using(exists(select 1 from public.athlete_profiles p where p.athlete_id=session_types.athlete_id and p.status='approved'));
create policy admin_sessions on public.session_types for select to authenticated using((select private.is_admin()));
grant update(day_of_week,start_time,end_time) on public.weekly_availability to authenticated;
create table public.unavailable_dates (
 id uuid primary key default gen_random_uuid(), athlete_id uuid not null references public.members(id), day date not null, unique(athlete_id,day)
);
alter table public.unavailable_dates enable row level security;
revoke all on public.unavailable_dates from anon,authenticated;
grant select,insert,delete on public.unavailable_dates to authenticated;
create policy own_days_off on public.unavailable_dates for all to authenticated using(athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete')) with check(athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'));

create table public.bookings (
 id uuid primary key default gen_random_uuid(),
 athlete_id uuid references public.members(id) on delete set null, runner_id uuid references public.members(id) on delete set null,
 session_id uuid not null references public.session_types(id),
 starts_at timestamptz not null, ends_at timestamptz not null,
 title text not null, price_pence integer not null, athlete_name text not null, runner_name text not null,
 notes text not null default '' check(length(notes)<=1000),
 status text not null default 'confirmed' check(status in ('requested','confirmed','cancelled','declined')),
 created_at timestamptz not null default now(), check(athlete_id<>runner_id), check(ends_at>starts_at),
 confirmation_email_sent_at timestamptz,
 exclude using gist (athlete_id with =, tstzrange(starts_at,ends_at,'[)') with &&) where(status in ('requested','confirmed')),
 exclude using gist (runner_id with =, tstzrange(starts_at,ends_at,'[)') with &&) where(status in ('requested','confirmed'))
);
create index bookings_session on public.bookings(session_id);
create index bookings_runner on public.bookings(runner_id,starts_at);
create index bookings_athlete on public.bookings(athlete_id,starts_at);
alter table public.bookings enable row level security;
revoke all on public.bookings from anon,authenticated;
grant select on public.bookings to authenticated;
create policy own_bookings on public.bookings for select to authenticated using((select auth.uid()) in (athlete_id,runner_id));

-- Deliberately narrow public calendar API: exposes available timestamps, never customer details.
create function public.available_slots(p_session uuid,p_from date,p_days integer default 14)
returns table(starts_at timestamptz,ends_at timestamptz) language sql stable security definer set search_path='' as $$
 with session as (
 select s.* from public.session_types s join public.athlete_profiles p on p.athlete_id=s.athlete_id and p.status='approved' where s.id=p_session
 ), candidates as (
 select s.athlete_id,t as start_at,t+make_interval(mins=>s.minutes) as end_at from session s cross join generate_series(
 greatest(p_from,(now() at time zone 'Europe/London')::date)::timestamp at time zone 'Europe/London',
 (least(p_from+least(greatest(p_days,1),31),(now() at time zone 'Europe/London')::date+60))::timestamp at time zone 'Europe/London' - interval '15 minutes', interval '15 minutes') t
 ) select distinct c.start_at,c.end_at from candidates c join public.weekly_availability w on w.athlete_id=c.athlete_id
 where c.start_at>now()+(select private.booking_minimum_notice()) and c.start_at<now()+interval '60 days'
 and w.day_of_week=extract(isodow from c.start_at at time zone 'Europe/London')::integer-1
 and (c.start_at at time zone 'Europe/London')::date=(c.end_at at time zone 'Europe/London')::date
 and (c.start_at at time zone 'Europe/London')::time>=w.start_time and (c.end_at at time zone 'Europe/London')::time<=w.end_time
 and (c.end_at at time zone 'Europe/London')-(c.start_at at time zone 'Europe/London')=c.end_at-c.start_at
 and not exists(select 1 from public.unavailable_dates d where d.athlete_id=c.athlete_id and d.day=(c.start_at at time zone 'Europe/London')::date)
 and not exists(select 1 from public.bookings b where c.athlete_id in (b.athlete_id,b.runner_id) and b.status in ('requested','confirmed') and tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(c.start_at,c.end_at,'[)')) order by c.start_at;
$$;
create function public.reserve_session(p_session uuid,p_start timestamptz,p_notes text default '',p_expected_price integer default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.session_types; p public.athlete_profiles; finish timestamptz; result uuid; participant uuid;
begin
 if auth.uid() is null then raise exception 'Sign in to reserve a session'; end if;
 select * into s from public.session_types where id=p_session for share;
 if not found or s.athlete_id=auth.uid() then raise exception 'Choose another athlete'; end if;
 -- Serialize requests for this athlete; exclusion constraints also cover concurrent requests.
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
create function public.change_booking(p_booking uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select * into b from public.bookings where id=p_booking and auth.uid() in (athlete_id,runner_id) for update;
 if not found or b.starts_at<=now() then raise exception 'Reservation cannot be changed'; end if;
 if not ((p_status='cancelled' and b.status in ('requested','confirmed')) or (auth.uid()=b.athlete_id and b.status in ('requested','confirmed') and p_status in ('confirmed','declined'))) then raise exception 'Invalid reservation change'; end if;
 update public.bookings set status=p_status where id=b.id;
end; $$;
revoke all on function public.available_slots(uuid,date,integer),public.reserve_session(uuid,timestamptz,text,integer),public.change_booking(uuid,text) from public,anon,authenticated;
grant execute on function public.available_slots(uuid,date,integer) to anon;
grant execute on function public.reserve_session(uuid,timestamptz,text,integer),public.change_booking(uuid,text) to authenticated;
commit;
