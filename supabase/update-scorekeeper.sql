-- League Night update: each match shows who is keeping score. Players pick their own name on the Tonight page.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

alter table public.nights add column if not exists scorekeeper uuid references public.players(id) on delete set null;
grant update (scorekeeper) on public.nights to anon, authenticated;
