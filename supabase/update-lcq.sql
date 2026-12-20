-- League Night update: the last chance qualifier bracket (seeded single elimination for the last 2 playoff spots).
-- Safe to run more than once.

create table if not exists public.lcq (
  season text primary key,
  -- Team ids in seed order: seed 1 first.
  seeds uuid[] not null default '{}',
  -- Winner of each match, keyed "round-match" (both from 0), e.g. {"0-3": "<team id>"}.
  winners jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.lcq enable row level security;
drop policy if exists "read lcq" on public.lcq;
create policy "read lcq" on public.lcq for select to anon, authenticated using (true);

do $$ begin
  alter publication supabase_realtime add table public.lcq;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- Lock the seeds and record winners. Needs the league PIN. Pass null seeds to clear the bracket.
create or replace function public.admin_set_lcq(p_pin text, p_season text, p_seeds uuid[], p_winners jsonb)
returns public.lcq
language plpgsql security definer set search_path = public as $$
declare v public.lcq;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if p_seeds is null then
    delete from lcq where season = coalesce(p_season, '');
    return null;
  end if;
  insert into lcq (season, seeds, winners, updated_at)
  values (coalesce(p_season, ''), p_seeds, coalesce(p_winners, '{}'::jsonb), now())
  on conflict (season) do update set seeds = excluded.seeds, winners = excluded.winners, updated_at = now()
  returning * into v;
  return v;
end $$;
grant execute on function public.admin_set_lcq(text, text, uuid[], jsonb) to anon, authenticated;
