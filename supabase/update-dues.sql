-- League Night update: dues. Every game played costs a set fee ($3), paid by the player to the team and by the team to the league.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

-- One row per payment that has been marked paid: a player's dues for a night, or a team's dues for a night.
create table if not exists public.dues_paid (
  id text primary key,
  night_id uuid not null references public.nights(id) on delete cascade,
  kind text not null check (kind in ('player', 'team')),
  ref_id uuid not null,
  amount numeric not null default 0,
  paid_at timestamptz not null default now()
);
create index if not exists dues_paid_night_idx on public.dues_paid (night_id);

alter table public.dues_paid enable row level security;
drop policy if exists "read dues" on public.dues_paid;
create policy "read dues" on public.dues_paid for select to anon, authenticated using (true);
revoke insert, update, delete on public.dues_paid from anon, authenticated;
grant select on public.dues_paid to anon, authenticated;

-- Mark dues paid or not paid. Needs the league PIN.
create or replace function public.admin_set_paid(
  p_pin text, p_night uuid, p_kind text, p_ref uuid, p_amount numeric, p_paid boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare v_id text := p_night::text || ':' || p_kind || ':' || p_ref::text;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if p_kind not in ('player', 'team') then raise exception 'Pick player or team.'; end if;
  if p_paid then
    insert into dues_paid (id, night_id, kind, ref_id, amount) values (v_id, p_night, p_kind, p_ref, coalesce(p_amount, 0))
    on conflict (id) do update set amount = excluded.amount, paid_at = now();
  else
    delete from dues_paid where id = v_id;
  end if;
end $$;
grant execute on function public.admin_set_paid(text, uuid, text, uuid, numeric, boolean) to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dues_paid'
  ) then
    alter publication supabase_realtime add table public.dues_paid;
  end if;
end $$;
