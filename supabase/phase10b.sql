-- Outfi Phase 10b: must-pack pieces for trips
-- Run ONCE in Supabase > SQL Editor > New query > Run (after phase10.sql, BEFORE pushing the code)

alter table public.trips
  add column if not exists must_ids uuid[] not null default '{}';
