begin;
revoke all on function public.reserve_session(uuid,timestamptz,text,integer),public.change_booking(uuid,text) from anon;
commit;
