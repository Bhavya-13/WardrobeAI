-- Outfi Phase 11: outfits you make yourself
-- Run ONCE in Supabase > SQL Editor > New query > Run (BEFORE pushing the code)

alter table public.outfits
  add column if not exists source text not null default 'ai';

alter table public.outfits drop constraint if exists outfits_source_check;
alter table public.outfits
  add constraint outfits_source_check check (source in ('ai', 'user'));
