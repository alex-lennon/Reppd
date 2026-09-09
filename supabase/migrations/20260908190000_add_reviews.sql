-- Buyer ratings/reviews of athletes, one per booking, left once the call has
-- actually taken place. Backs the star ratings shown on athlete profiles.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  athlete_id uuid not null references public.athlete_profiles (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.reviews is 'A buyer''s rating/review of an athlete, tied 1:1 to the booking it was left for.';

create index reviews_athlete_id_idx on public.reviews (athlete_id);

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Aggregated ratings view, used for the star rating shown while browsing
-- ============================================================================

create view public.athlete_ratings as
select
  athlete_id,
  round(avg(rating)::numeric, 2) as avg_rating,
  count(*) as review_count
from public.reviews
group by athlete_id;

comment on view public.athlete_ratings is 'Aggregated rating summary per athlete, computed from reviews.';

-- ============================================================================
-- Row Level Security
-- ============================================================================

alter table public.reviews enable row level security;

-- Every signed-in user can read every review (the whole app sits behind
-- sign-in already; there's no separate "public" audience to restrict this from).
create policy reviews_select_authenticated
  on public.reviews for select
  to authenticated
  using (true);

-- A buyer can only review a booking that's actually theirs, for the athlete
-- that booking was actually with, and only once it's a paid booking whose
-- call time has passed -- not a pending/cancelled/refunded one.
create policy reviews_insert_own
  on public.reviews for insert
  to authenticated
  with check (
    auth.uid() = buyer_id
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.buyer_id = auth.uid()
        and b.athlete_id = athlete_id
        and b.status = 'confirmed'
        and b.scheduled_end < now()
    )
  );

create policy reviews_update_own
  on public.reviews for update
  to authenticated
  using (auth.uid() = buyer_id)
  with check (auth.uid() = buyer_id);

create policy reviews_delete_own
  on public.reviews for delete
  to authenticated
  using (auth.uid() = buyer_id);

-- ============================================================================
-- Grants
-- ============================================================================

grant select, insert, update, delete on public.reviews to authenticated;
grant select on public.athlete_ratings to anon, authenticated;
