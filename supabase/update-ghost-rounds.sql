-- League Night update: the ghost can be a different player each round.
-- Remembers which lineup slot is the ghost, so each round's ghost game can be found and its player changed.
-- In round 5, any one of the short team's players can play the extra game.
-- Safe to run more than once. Run after update-ghost.sql.

alter table public.nights add column if not exists home_ghost_slot int check (home_ghost_slot between 0 and 3);
alter table public.nights add column if not exists away_ghost_slot int check (away_ghost_slot between 0 and 3);

drop function if exists public.start_night_ghost(date, uuid, uuid, uuid[], uuid[], uuid, uuid);

-- p_*_ghost is who plays the ghost in round 1; p_*_ghost_slot is the ghost's place in the lineup (0 to 3).
create or replace function public.start_night_ghost(
  p_date date, p_home uuid, p_away uuid, p_home_lineup uuid[], p_away_lineup uuid[],
  p_home_ghost uuid, p_away_ghost uuid, p_home_ghost_slot int, p_away_ghost_slot int
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_side text;
  v_lineup uuid[];
  v_ghost uuid;
  v_slot int;
  v_distinct int;
  v_times int;
begin
  foreach v_side in array array['home', 'away'] loop
    v_lineup := case when v_side = 'home' then p_home_lineup else p_away_lineup end;
    v_ghost := case when v_side = 'home' then p_home_ghost else p_away_ghost end;
    v_slot := case when v_side = 'home' then p_home_ghost_slot else p_away_ghost_slot end;
    select count(distinct x) into v_distinct from unnest(v_lineup) x;
    if v_ghost is null then
      if v_distinct <> coalesce(array_length(v_lineup, 1), 0) then
        raise exception 'A player is listed twice in one lineup.';
      end if;
    else
      select count(*) into v_times from unnest(v_lineup) x where x = v_ghost;
      if v_times <> 2 or v_distinct <> 3 or v_slot is null or v_lineup[v_slot + 1] is distinct from v_ghost then
        raise exception 'Pick which player plays the ghost.';
      end if;
    end if;
  end loop;
  v_id := public.start_night(p_date, p_home, p_away, p_home_lineup, p_away_lineup);
  update nights set
    home_ghost = p_home_ghost, away_ghost = p_away_ghost,
    home_ghost_slot = case when p_home_ghost is null then null else p_home_ghost_slot end,
    away_ghost_slot = case when p_away_ghost is null then null else p_away_ghost_slot end
  where id = v_id;
  return v_id;
end $$;

-- Round 5: a team with a ghost may have one player play twice. Returns true if p_player may play another round 5 game.
create or replace function public.r5_can_play(n nights, p_side text, p_player uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_times int;
begin
  select count(*) into v_times from games where night_id = n.id and round = 5
    and (case when p_side = 'home' then home_p else away_p end) = p_player;
  if v_times = 0 then return true; end if;
  if v_times >= 2 or (case when p_side = 'home' then n.home_ghost else n.away_ghost end) is null then return false; end if;
  -- Only one player can take the ghost's game.
  return not exists (
    select 1 from games where night_id = n.id and round = 5
    group by (case when p_side = 'home' then home_p else away_p end) having count(*) >= 2
  );
end $$;

create or replace function public.r5_put(p_night uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n nights;
  k int;
  v_turn text;
begin
  select * into n from nights where id = p_night for update;
  if n.id is null then raise exception 'That night was not found.'; end if;
  if n.r5_first is null then raise exception 'Flip the coin first.'; end if;
  select count(*) into k from games where night_id = p_night and round = 5;
  if k >= 4 then raise exception 'Round 5 is already full.'; end if;
  v_turn := case when k % 2 = 0 then n.r5_first
                 when n.r5_first = 'home' then 'away' else 'home' end;
  if not exists (select 1 from players where id = p_player)
     or exists (
    select 1 from players
    where id = p_player and team_id = case when v_turn = 'home' then n.away_id else n.home_id end
  ) then raise exception 'It''s the other team''s turn to put up a player.'; end if;
  if not public.r5_can_play(n, v_turn, p_player) then raise exception 'That player already played in round 5.'; end if;
  update nights set r5_pending = jsonb_build_object('side', v_turn, 'pid', p_player) where id = p_night;
end $$;

create or replace function public.r5_answer(p_night uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n nights;
  k int;
  v_side text;
  v_pid uuid;
begin
  select * into n from nights where id = p_night for update;
  if n.r5_pending is null then raise exception 'Nobody has been put up yet.'; end if;
  select count(*) into k from games where night_id = p_night and round = 5;
  if k >= 4 then raise exception 'Round 5 is already full.'; end if;
  v_side := n.r5_pending ->> 'side';
  v_pid := (n.r5_pending ->> 'pid')::uuid;
  if not exists (select 1 from players where id = p_player)
     or exists (
    select 1 from players
    where id = p_player and team_id = case when v_side = 'home' then n.home_id else n.away_id end
  ) then raise exception 'Pick a player from the other team.'; end if;
  if not public.r5_can_play(n, case when v_side = 'home' then 'away' else 'home' end, p_player) then
    raise exception 'That player already played in round 5.';
  end if;
  insert into games (id, night_id, round, slot, home_p, away_p, home_hcp, away_hcp)
  select p_night::text || '-5-' || k, p_night, 5, k, h.id, a.id, h.handicap, a.handicap
  from players h, players a
  where h.id = case when v_side = 'home' then v_pid else p_player end
    and a.id = case when v_side = 'home' then p_player else v_pid end;
  update nights set r5_pending = null where id = p_night;
end $$;

revoke execute on function public.r5_can_play(nights, text, uuid) from public, anon, authenticated;
grant execute on function public.start_night_ghost(date, uuid, uuid, uuid[], uuid[], uuid, uuid, int, int) to anon, authenticated;
