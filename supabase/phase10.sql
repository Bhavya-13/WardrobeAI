-- Outfi Phase 10: Trip planner
-- Run ONCE in Supabase > SQL Editor > New query > Run  (BEFORE you push the new code)

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  city text not null,
  days int not null check (days between 1 and 30),
  start_date date,
  outfit_count int not null,
  note text,
  weather text,          -- the AI's estimate of the usual weather (not a live forecast)
  temp_low int,
  temp_high int,
  rain boolean,
  tips text[] not null default '{}',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists trips_user_created_idx
  on public.trips (user_id, created_at desc);

alter table public.trips enable row level security;

create policy "trips select own" on public.trips
  for select to authenticated using (user_id = auth.uid());
create policy "trips insert own" on public.trips
  for insert to authenticated with check (user_id = auth.uid());
create policy "trips update own" on public.trips
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "trips delete own" on public.trips
  for delete to authenticated using (user_id = auth.uid());

-- Trip outfits live in the normal outfits table, tagged with their trip and day.
alter table public.outfits
  add column if not exists trip_id uuid references public.trips(id) on delete cascade;
alter table public.outfits
  add column if not exists trip_day int;

create index if not exists outfits_trip_idx on public.outfits (trip_id, trip_day);
