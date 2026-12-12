-- Outfi Phase 12: packing lists from outfits you pick, with packed ticks
-- Run ONCE in Supabase > SQL Editor > New query > Run (BEFORE pushing the code)
-- Needs phase10.sql and phase10b.sql already run.

-- A trip can now be planned by the AI ('ai') or put together by you ('manual').
alter table public.trips add column if not exists kind text not null default 'ai';
alter table public.trips drop constraint if exists trips_kind_check;
alter table public.trips add constraint trips_kind_check check (kind in ('ai', 'manual'));
-- your own lists do not need a number of days
alter table public.trips alter column days drop not null;

-- Outfits you added to a trip (the outfit itself is not moved or copied)
create table if not exists public.trip_outfits (
  trip_id uuid not null references public.trips(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, outfit_id)
);
alter table public.trip_outfits enable row level security;
create policy "trip_outfits select own" on public.trip_outfits
  for select to authenticated using (user_id = auth.uid());
create policy "trip_outfits insert own" on public.trip_outfits
  for insert to authenticated with check (user_id = auth.uid());
create policy "trip_outfits update own" on public.trip_outfits
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "trip_outfits delete own" on public.trip_outfits
  for delete to authenticated using (user_id = auth.uid());

-- Pieces you have ticked as packed, per trip
create table if not exists public.trip_packed (
  trip_id uuid not null references public.trips(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, item_id)
);
alter table public.trip_packed enable row level security;
create policy "trip_packed select own" on public.trip_packed
  for select to authenticated using (user_id = auth.uid());
create policy "trip_packed insert own" on public.trip_packed
  for insert to authenticated with check (user_id = auth.uid());
create policy "trip_packed update own" on public.trip_packed
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "trip_packed delete own" on public.trip_packed
  for delete to authenticated using (user_id = auth.uid());
