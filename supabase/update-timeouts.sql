-- League Night update: timeouts are called during a game, any number per game, with a shared 2-minute clock.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

-- How many timeouts each player called in a game.
alter table public.games add column if not exists home_tos int not null default 0 check (home_tos >= 0);
alter table public.games add column if not exists away_tos int not null default 0 check (away_tos >= 0);
-- Carry over timeouts marked the old way (one per game).
update public.games set home_tos = 1 where home_to and home_tos = 0;
update public.games set away_tos = 1 where away_to and away_tos = 0;

-- The timeout running right now, so every phone shows the same clock.
alter table public.nights add column if not exists to_started_at timestamptz;
alter table public.nights add column if not exists to_side text check (to_side in ('home', 'away'));
alter table public.nights add column if not exists to_player uuid references public.players(id);

-- Call a timeout (p_delta = 1) or take one back (p_delta = -1). Keeps each team within the night's limit.
create or replace function public.call_timeout(p_game text, p_side text, p_delta int) returns public.games
language plpgsql security definer set search_path = public as $$
declare
  g games;
  v_used int;
  v_allowed int;
  v_player uuid;
begin
  if p_side not in ('home', 'away') then raise exception 'Pick a side.'; end if;
  select * into g from games where id = p_game for update;
  if g.id is null then raise exception 'That game was not found.'; end if;
  perform 1 from nights where id = g.night_id for update;
  v_player := case when p_side = 'home' then g.home_p else g.away_p end;
  if p_delta > 0 then
    select coalesce(timeouts, 10) into v_allowed from league where id = 1;
    select coalesce(sum(case when p_side = 'home' then home_tos else away_tos end), 0) into v_used
    from games where night_id = g.night_id;
    if v_used >= v_allowed then raise exception 'That team has used all % timeouts.', v_allowed; end if;
    if p_side = 'home' then
      update games set home_tos = home_tos + 1, home_to = true, updated_at = now() where id = p_game returning * into g;
    else
      update games set away_tos = away_tos + 1, away_to = true, updated_at = now() where id = p_game returning * into g;
    end if;
    update nights set to_started_at = now(), to_side = p_side, to_player = v_player where id = g.night_id;
  else
    if p_side = 'home' then
      update games set home_tos = greatest(home_tos - 1, 0), home_to = home_tos - 1 > 0, updated_at = now()
      where id = p_game returning * into g;
    else
      update games set away_tos = greatest(away_tos - 1, 0), away_to = away_tos - 1 > 0, updated_at = now()
      where id = p_game returning * into g;
    end if;
    -- Taking one back stops that player's clock if it's still running.
    update nights set to_started_at = null, to_side = null, to_player = null
    where id = g.night_id and to_player = v_player and to_side = p_side;
  end if;
  return g;
end $$;

-- Stop the clock early for everyone.
create or replace function public.end_timeout(p_night uuid) returns void
language sql security definer set search_path = public as $$
  update nights set to_started_at = null, to_side = null, to_player = null where id = p_night;
$$;

grant select on public.games, public.nights to anon, authenticated;
grant execute on function public.call_timeout(text, text, int), public.end_timeout(uuid) to anon, authenticated;
