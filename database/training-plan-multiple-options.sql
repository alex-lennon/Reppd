create table if not exists public.training_plan_products (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.members(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  duration_weeks integer not null check (duration_weeks between 1 and 52),
  price_pence integer not null check (price_pence between 1 and 999999),
  sort_order integer not null default 0 check (sort_order between 0 and 11),
  created_at timestamptz not null default now()
);

create index if not exists training_plan_products_athlete_sort_idx
  on public.training_plan_products (athlete_id, sort_order);

alter table public.training_plan_products enable row level security;
revoke all on public.training_plan_products from anon, authenticated;
grant select on public.training_plan_products to anon, authenticated;
grant insert, update, delete on public.training_plan_products to authenticated;

drop policy if exists public_training_plan_products on public.training_plan_products;
create policy public_training_plan_products on public.training_plan_products
  for select to anon, authenticated
  using (exists (
    select 1 from public.athlete_profiles p
    where p.athlete_id = training_plan_products.athlete_id and p.status = 'approved'
  ));

drop policy if exists own_training_plan_products on public.training_plan_products;
create policy own_training_plan_products on public.training_plan_products
  for all to authenticated
  using (athlete_id = (select auth.uid()))
  with check (athlete_id = (select auth.uid()));

insert into public.training_plan_products (athlete_id, name, duration_weeks, price_pence, sort_order)
select o.athlete_id, 'Training plan', o.default_duration_weeks, o.one_time_price_pence, 0
from public.training_plan_offers o
where not exists (
  select 1 from public.training_plan_products p where p.athlete_id = o.athlete_id
);

create or replace function public.save_training_plan_setup(
  p_plan_options jsonb,
  p_monthly_price_pence integer
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_option jsonb;
  v_first jsonb;
begin
  if v_user_id is null or not exists (
    select 1 from public.members m where m.id = v_user_id and m.role = 'athlete'
  ) then
    raise exception 'Coach access is required.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_plan_options) <> 'array'
    or jsonb_array_length(p_plan_options) < 1
    or jsonb_array_length(p_plan_options) > 12 then
    raise exception 'Add between 1 and 12 training plans.';
  end if;
  if p_monthly_price_pence is not null
    and p_monthly_price_pence not between 1 and 999999 then
    raise exception 'Invalid monthly price.';
  end if;

  for v_option in select value from jsonb_array_elements(p_plan_options) as options(value)
  loop
    if jsonb_typeof(v_option) <> 'object'
      or jsonb_typeof(v_option -> 'name') <> 'string'
      or length(trim(v_option ->> 'name')) not between 1 and 80
      or coalesce(v_option ->> 'duration_weeks', '') !~ '^[0-9]{1,2}$'
      or (v_option ->> 'duration_weeks')::integer not between 1 and 52
      or coalesce(v_option ->> 'price_pence', '') !~ '^[0-9]{1,6}$'
      or (v_option ->> 'price_pence')::integer not between 1 and 999999 then
      raise exception 'One or more training plan options are invalid.';
    end if;
  end loop;

  v_first := p_plan_options -> 0;
  insert into public.training_plan_offers (
    athlete_id, one_time_price_pence, default_duration_weeks, support_days, monthly_price_pence
  ) values (
    v_user_id,
    (v_first ->> 'price_pence')::integer,
    (v_first ->> 'duration_weeks')::integer,
    28,
    p_monthly_price_pence
  )
  on conflict (athlete_id) do update set
    one_time_price_pence = excluded.one_time_price_pence,
    default_duration_weeks = excluded.default_duration_weeks,
    monthly_price_pence = excluded.monthly_price_pence,
    updated_at = now();

  delete from public.training_plan_products where athlete_id = v_user_id;
  insert into public.training_plan_products (
    athlete_id, name, duration_weeks, price_pence, sort_order
  )
  select
    v_user_id,
    trim(options.value ->> 'name'),
    (options.value ->> 'duration_weeks')::integer,
    (options.value ->> 'price_pence')::integer,
    (options.ordinality - 1)::integer
  from jsonb_array_elements(p_plan_options) with ordinality as options(value, ordinality);
end;
$$;

revoke all on function public.save_training_plan_setup(jsonb, integer) from public, anon, authenticated;
grant execute on function public.save_training_plan_setup(jsonb, integer) to authenticated;
