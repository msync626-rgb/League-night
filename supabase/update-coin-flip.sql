-- League Night update: a real coin flip for round 5.
-- The home team flips, the away team calls heads or tails, and the winner of the flip
-- chooses which team puts up first.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

alter table public.nights add column if not exists r5_call text check (r5_call in ('heads', 'tails'));
alter table public.nights add column if not exists r5_coin text check (r5_coin in ('heads', 'tails'));
alter table public.nights add column if not exists r5_winner text check (r5_winner in ('home', 'away'));

-- The home team flips; p_call is the away team's call. Saves how the coin landed and who won the flip.
create or replace function public.r5_coin_flip(p_night uuid, p_call text) returns text
language plpgsql security definer set search_path = public as $$
declare
  n nights;
  v_coin text;
begin
  if p_call not in ('heads', 'tails') then raise exception 'Call heads or tails.'; end if;
  select * into n from nights where id = p_night for update;
  if n.id is null then raise exception 'That night was not found.'; end if;
  if n.r5_winner is not null or n.r5_first is not null then return n.r5_coin; end if;
  v_coin := case when random() < 0.5 then 'heads' else 'tails' end;
  update nights
     set r5_call = p_call,
         r5_coin = v_coin,
         r5_winner = case when v_coin = p_call then 'away' else 'home' end
   where id = p_night;
  return v_coin;
end $$;

-- The team that won the flip picks who puts up first.
create or replace function public.r5_choose(p_night uuid, p_first text) returns void
language plpgsql security definer set search_path = public as $$
declare n nights;
begin
  if p_first not in ('home', 'away') then raise exception 'Pick a team.'; end if;
  select * into n from nights where id = p_night for update;
  if n.id is null then raise exception 'That night was not found.'; end if;
  if n.r5_winner is null then raise exception 'Flip the coin first.'; end if;
  if n.r5_first is not null then return; end if;
  update nights set r5_first = p_first where id = p_night;
end $$;

grant execute on function public.r5_coin_flip(uuid, text), public.r5_choose(uuid, text) to anon, authenticated;
