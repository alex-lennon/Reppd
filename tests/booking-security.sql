-- Runs atomically and rolls back all synthetic users and records.
begin;
create temporary table fixture(k text primary key,v uuid);
insert into fixture values('athlete',gen_random_uuid()),('runner',gen_random_uuid()),('other',gen_random_uuid());
grant select on fixture to anon,authenticated;
insert into auth.users(id,raw_user_meta_data) select v,jsonb_build_object('full_name','REPPD test '||k) from fixture;
update public.members set role='athlete' where id=(select v from fixture where k='athlete');
insert into public.athlete_profiles(athlete_id,display_name,bio,location,events,achievements,photo_path,status)
select v,'Test Athlete','Test bio','Leeds, UK',array['5K & 10K'],array['Test achievement'],v::text||'/test.jpg','pending' from fixture where k='athlete';
insert into public.session_types(athlete_id,title,minutes,price_pence)select v,'Test consultation',30,3050 from fixture where k='athlete';
insert into public.weekly_availability(athlete_id,day_of_week,start_time,end_time)select v,d,'09:00','17:00' from fixture cross join generate_series(0,6)d where k='athlete';
set local role anon;
do $$begin
 if exists(select 1 from public.athlete_profiles where athlete_id=(select v from fixture where k='athlete')) then raise exception 'Draft profile leaked';end if;
 if exists(select 1 from public.session_types where athlete_id=(select v from fixture where k='athlete')) then raise exception 'Draft sessions leaked';end if;
 if has_function_privilege('anon','public.reserve_session(uuid,timestamptz,text,integer,boolean)','execute') then raise exception 'Anonymous booking permission';end if;
end $$;
reset role;
update public.athlete_profiles set status='approved' where athlete_id=(select v from fixture where k='athlete');
set local role authenticated;
select set_config('request.jwt.claim.sub',(select v::text from fixture where k='runner'),true);
do $$declare s uuid; t timestamptz; b uuid; begin
 select id into s from public.session_types where athlete_id=(select v from fixture where k='athlete');
 select starts_at into t from public.available_slots(s,current_date+2,1) limit 1;
 if t is null then raise exception 'No slots generated';end if;
 if exists(select 1 from public.available_slots(s,current_date+2,1) where (starts_at at time zone 'Europe/London')::date<>current_date+2 or ends_at-starts_at<>interval '30 minutes')then raise exception 'Wrong slot date or duration';end if;
 if date '2026-10-26'<current_date+60 and date '2026-10-24'>current_date+1 then
  if not exists(select 1 from public.available_slots(s,'2026-10-24',1) where starts_at='2026-10-24T08:00:00Z') then raise exception 'BST offset wrong';end if;
  if not exists(select 1 from public.available_slots(s,'2026-10-26',1) where starts_at='2026-10-26T09:00:00Z') then raise exception 'GMT offset wrong';end if;
 end if;
 begin perform public.review_athlete((select v from fixture where k='athlete'),true);raise exception 'Runner approved profile';exception when raise_exception then if SQLERRM='Runner approved profile' then raise;end if;end;
 begin update public.members set role='athlete' where id=auth.uid();raise exception 'Runner changed role';exception when insufficient_privilege then null;end;
 begin perform public.reserve_session(s,t,'',1,true);raise exception 'Price mismatch accepted';exception when raise_exception then if SQLERRM='Price mismatch accepted' then raise;end if;end;
 b:=public.reserve_session(s,t,'Test question',3050,true);
 if exists(select 1 from public.available_slots(s,current_date+2,1) where starts_at=t) then raise exception 'Reserved slot still available';end if;
 begin perform public.reserve_session(s,t,'',3050,true);raise exception 'Double booking allowed';exception when raise_exception then if SQLERRM='Double booking allowed' then raise;end if;end;
 begin perform public.change_booking(b,'confirmed');raise exception 'Runner confirmed own request';exception when raise_exception then if SQLERRM='Runner confirmed own request' then raise;end if;end;
 perform public.change_booking(b,'cancelled');
 if not exists(select 1 from public.available_slots(s,current_date+2,1) where starts_at=t) then raise exception 'Cancellation did not release slot';end if;
 perform public.reserve_session(s,t,'Second request',3050,true);
end $$;
select set_config('request.jwt.claim.sub',(select v::text from fixture where k='other'),true);
do $$begin
 if exists(select 1 from public.bookings where athlete_id=(select v from fixture where k='athlete'))then raise exception 'Other runner saw bookings';end if;
 begin update public.athlete_profiles set bio='Tampered' where athlete_id=(select v from fixture where k='athlete');if found then raise exception 'Other user edited profile';end if;end;
end $$;
select set_config('request.jwt.claim.sub',(select v::text from fixture where k='athlete'),true);
do $$declare s uuid; b uuid; begin
 select id into s from public.session_types where athlete_id=auth.uid();
 select id into b from public.bookings where athlete_id=auth.uid() and status='requested';
 perform public.change_booking(b,'confirmed');
 if not exists(select 1 from public.bookings where id=b and status='confirmed')then raise exception 'Athlete confirmation failed';end if;
 insert into public.unavailable_dates(athlete_id,day) values(auth.uid(),current_date+3);
 if exists(select 1 from public.available_slots(s,current_date+3,1)) then raise exception 'Blocked date available';end if;
 begin delete from public.session_types where id=s;raise exception 'Session history deleted';exception when foreign_key_violation then null;end;
 update public.athlete_profiles set bio='Changed bio' where athlete_id=auth.uid();
 if not exists(select 1 from public.athlete_profiles where athlete_id=auth.uid() and status='draft')then raise exception 'Edit bypassed review';end if;
end $$;
reset role;
delete from public.members where id=(select v from fixture where k='runner');
do $$begin
 if exists(select 1 from public.bookings where runner_id=(select v from fixture where k='runner')) then
  raise exception 'Deleted member still owns booking';
 end if;
end $$;
select 'PASS: draft privacy, session privacy, role security, price verification, reservation creation, conflict checks, cancellation, customer privacy, confirmation, dates off, historical sessions and reapproval' as result;
rollback;
