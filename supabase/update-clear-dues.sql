-- League Night update: dues can be cleared without touching any scores.
-- Matches started before dues_cleared_at owe nothing, and the season fee is cleared for dues_cleared_season.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).
alter table public.league add column if not exists dues_cleared_at timestamptz;
alter table public.league add column if not exists dues_cleared_season text;
