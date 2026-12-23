-- League Night: database setup for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.
--
-- BEFORE YOU RUN IT: change the PIN on the line marked "CHANGE THIS PIN" near the bottom.
-- The PIN is what lets you add or change teams, players and the season.
-- Anyone with the link can start nights and enter scores without a PIN.

-- ---------- Tables ----------

create table if not exists public.league (
  id int primary key default 1 check (id = 1),
  season text not null default '',
  -- Which team gets the handicap difference added each round: the one whose players' handicaps add up 'lower' or 'higher'.
  hcp_to text not null default 'lower' check (hcp_to in ('lower', 'higher')),
  -- Standings points for winning a round. A tied round splits them.
  round_points int not null default 2 check (round_points >= 0),
  -- Extra balls added to a team's round total for an 8 on the break.
  eb_bonus numeric not null default 3,
  -- Standings points for the team with the most total balls on the night (balls + handicap + bonuses).
  night_bonus int not null default 3 check (night_bonus >= 0),
  -- Timeouts each team gets per night.
  timeouts int not null default 10 check (timeouts >= 0),
  -- Percent of the season's possible games (5 a night) a player needs to be ranked.
  min_pct numeric not null default 40 check (min_pct between 0 and 100)
);
insert into public.league (id, season) values (1, '') on conflict (id) do nothing;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- The team's home bar, where it hosts.
  bar text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team_id uuid references public.teams(id) on delete set null,
  -- League handicaps run from 3.0 to 8.0.
  handicap numeric(3,1) not null default 5.0 check (handicap between 3.0 and 8.0),
  created_at timestamptz not null default now()
);

create table if not exists public.nights (
  id uuid primary key default gen_random_uuid(),
  season text not null default '',
  date date not null default current_date,
  home_id uuid not null references public.teams(id),
  away_id uuid not null references public.teams(id),
  home_lineup uuid[] not null,
  away_lineup uuid[] not null,
  r5_first text check (r5_first in ('home', 'away')),
  r5_pending jsonb,
  status text not null default 'live' check (status in ('live', 'final')),
  -- Each team's MVP for the night, picked by the other team.
  home_mvp uuid references public.players(id),
  away_mvp uuid references public.players(id),
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id text primary key,
  night_id uuid not null references public.nights(id) on delete cascade,
  round int not null check (round between 1 and 5),
  slot int not null check (slot between 0 and 3),
  home_p uuid not null references public.players(id),
  away_p uuid not null references public.players(id),
  -- Each player's handicap when the game was set up, so later changes don't rewrite old nights.
  home_hcp numeric not null default 0,
  away_hcp numeric not null default 0,
  winner text check (winner in ('home', 'away')),
  loser_balls int not null default 0 check (loser_balls between 0 and 7),
  end_type text not null default 'normal' check (end_type in ('normal', 'tablerun', 'early8', 'scratch8')),
  br boolean not null default false,
  eb boolean not null default false,
  -- Timeout used by the home / away player in this game.
  home_to boolean not null default false,
  away_to boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (night_id, round, slot)
);
create index if not exists games_night_idx on public.games (night_id);

-- Totals carried in from before the app, for example a season's stats sheet. Added to each player's stats.
create table if not exists public.player_history (
  player_id uuid not null references public.players(id) on delete cascade,
  season text not null default '',
  label text not null default '',
  nights int not null default 0,
  gp int not null default 0,
  w int not null default 0,
  l int not null default 0,
  pts int not null default 0,
  pa int not null default 0,
  shut int not null default 0,
  br int not null default 0,
  eb int not null default 0,
  mvp int not null default 0,
  primary key (player_id, season)
);

-- Team totals carried in from before the app, for example a season's team standings sheet.
create table if not exists public.team_history (
  team_id uuid not null references public.teams(id) on delete cascade,
  season text not null default '',
  label text not null default '',
  matches int not null default 0,
  pf numeric not null default 0,
  pa numeric not null default 0,
  bf numeric not null default 0,
  ba numeric not null default 0,
  hr numeric not null default 0,
  hg numeric not null default 0,
  shut int not null default 0,
  eb int not null default 0,
  br int not null default 0,
  sweep int not null default 0,
  primary key (team_id, season)
);

-- The season schedule. Home hosts away at the home team's bar; no away team means a bye.
create table if not exists public.schedule (
  id uuid primary key default gen_random_uuid(),
  season text not null default '',
  week int not null,
  date date not null,
  home_id uuid not null references public.teams(id) on delete cascade,
  away_id uuid references public.teams(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists schedule_season_idx on public.schedule (season, week);

-- Holds the admin PIN. Row level security is on with no policies, so the app can never read it.
create table if not exists public.admin_secret (
  id int primary key default 1 check (id = 1),
  pin text not null
);

-- ---------- Who can do what ----------

alter table public.league enable row level security;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.nights enable row level security;
alter table public.games enable row level security;
alter table public.admin_secret enable row level security;
alter table public.player_history enable row level security;
alter table public.team_history enable row level security;
alter table public.schedule enable row level security;

-- Everyone can read the league data.
drop policy if exists "read league" on public.league;
create policy "read league" on public.league for select to anon, authenticated using (true);
drop policy if exists "read teams" on public.teams;
create policy "read teams" on public.teams for select to anon, authenticated using (true);
drop policy if exists "read players" on public.players;
create policy "read players" on public.players for select to anon, authenticated using (true);
drop policy if exists "read nights" on public.nights;
create policy "read nights" on public.nights for select to anon, authenticated using (true);
drop policy if exists "read games" on public.games;
create policy "read games" on public.games for select to anon, authenticated using (true);
drop policy if exists "read history" on public.player_history;
create policy "read history" on public.player_history for select to anon, authenticated using (true);
drop policy if exists "read team history" on public.team_history;
create policy "read team history" on public.team_history for select to anon, authenticated using (true);
drop policy if exists "read schedule" on public.schedule;
create policy "read schedule" on public.schedule for select to anon, authenticated using (true);

-- Anyone can enter or fix a game's score, pick MVPs, and finish or reopen a night. Nothing else directly.
drop policy if exists "score games" on public.games;
create policy "score games" on public.games for update to anon, authenticated using (true) with check (true);
drop policy if exists "finish nights" on public.nights;
create policy "finish nights" on public.nights for update to anon, authenticated using (true) with check (true);

revoke insert, update, delete on public.games from anon, authenticated;
grant update (winner, loser_balls, end_type, br, eb, home_to, away_to, updated_at) on public.games to anon, authenticated;
revoke insert, update, delete on public.nights from anon, authenticated;
grant update (status, home_mvp, away_mvp) on public.nights to anon, authenticated;
revoke insert, update, delete on public.teams, public.players, public.league, public.player_history, public.team_history, public.schedule from anon, authenticated;
revoke all on public.admin_secret from anon, authenticated;

-- ---------- Starting nights and round 5 (open to everyone) ----------

create or replace function public.start_night(
  p_date date, p_home uuid, p_away uuid, p_home_lineup uuid[], p_away_lineup uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_season text;
  r int;
  i int;
begin
  if p_home = p_away then raise exception 'Pick two different teams.'; end if;
  if coalesce(array_length(p_home_lineup, 1), 0) <> 4 or coalesce(array_length(p_away_lineup, 1), 0) <> 4 then
    raise exception 'Each lineup needs 4 players.';
  end if;
  select season into v_season from league where id = 1;
  insert into nights (season, date, home_id, away_id, home_lineup, away_lineup)
  values (coalesce(v_season, ''), coalesce(p_date, current_date), p_home, p_away, p_home_lineup, p_away_lineup)
  returning id into v_id;
  -- Rounds 1 to 4: each home player plays every away player once.
  for r in 1..4 loop
    for i in 0..3 loop
      insert into games (id, night_id, round, slot, home_p, away_p, home_hcp, away_hcp)
      select v_id::text || '-' || r || '-' || i, v_id, r, i, h.id, a.id, h.handicap, a.handicap
      from players h, players a
      where h.id = p_home_lineup[i + 1] and a.id = p_away_lineup[((i + r - 1) % 4) + 1];
    end loop;
  end loop;
  return v_id;
end $$;

create or replace function public.r5_flip(p_night uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  update nights set r5_first = case when random() < 0.5 then 'home' else 'away' end
  where id = p_night and r5_first is null;
  select r5_first into v from nights where id = p_night;
  return v;
end $$;

-- The team whose turn it is puts up a player.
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
  -- Subs are allowed, so only refuse a player who belongs to the other team.
  if not exists (select 1 from players where id = p_player)
     or exists (
    select 1 from players
    where id = p_player and team_id = case when v_turn = 'home' then n.away_id else n.home_id end
  ) then raise exception 'It''s the other team''s turn to put up a player.'; end if;
  if exists (
    select 1 from games where night_id = p_night and round = 5
      and (case when v_turn = 'home' then home_p else away_p end) = p_player
  ) then raise exception 'That player already played in round 5.'; end if;
  update nights set r5_pending = jsonb_build_object('side', v_turn, 'pid', p_player) where id = p_night;
end $$;

-- The other team answers with who plays them, which creates the game.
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
  if exists (
    select 1 from games where night_id = p_night and round = 5
      and (case when v_side = 'home' then away_p else home_p end) = p_player
  ) then raise exception 'That player already played in round 5.'; end if;
  insert into games (id, night_id, round, slot, home_p, away_p, home_hcp, away_hcp)
  select p_night::text || '-5-' || k, p_night, 5, k, h.id, a.id, h.handicap, a.handicap
  from players h, players a
  where h.id = case when v_side = 'home' then v_pid else p_player end
    and a.id = case when v_side = 'home' then p_player else v_pid end;
  update nights set r5_pending = null where id = p_night;
end $$;

create or replace function public.r5_cancel(p_night uuid) returns void
language sql security definer set search_path = public as $$
  update nights set r5_pending = null where id = p_night;
$$;

-- Swap the player in a game that hasn't been scored yet, for example to put in a sub.
create or replace function public.set_game_player(p_game text, p_side text, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g games; v_hcp numeric;
begin
  select * into g from games where id = p_game for update;
  if g.id is null then raise exception 'That game was not found.'; end if;
  if g.winner is not null then raise exception 'Clear the result before changing the player.'; end if;
  select handicap into v_hcp from players where id = p_player;
  if v_hcp is null then raise exception 'That player was not found.'; end if;
  if p_side = 'home' then
    update games set home_p = p_player, home_hcp = v_hcp, updated_at = now() where id = p_game;
  else
    update games set away_p = p_player, away_hcp = v_hcp, updated_at = now() where id = p_game;
  end if;
end $$;

-- ---------- Admin actions (need the PIN) ----------

create or replace function public.pin_ok(p_pin text) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from admin_secret where id = 1 and pin = p_pin);
$$;

create or replace function public.check_pin(p_pin text) returns boolean
language sql security definer set search_path = public stable as $$
  select public.pin_ok(p_pin);
$$;

create or replace function public.admin_save_team(p_pin text, p_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Give the team a name.'; end if;
  if p_id is null then
    insert into teams (name) values (trim(p_name)) returning id into v_id;
  else
    update teams set name = trim(p_name) where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.admin_remove_team(p_pin text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if exists (select 1 from nights where home_id = p_id or away_id = p_id) then
    raise exception 'This team has played nights, so it stays to keep the standings right. Rename it instead.';
  end if;
  update players set team_id = null where team_id = p_id;
  delete from teams where id = p_id;
end $$;

create or replace function public.admin_save_player(p_pin text, p_id uuid, p_name text, p_team uuid, p_handicap numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Give the player a name.'; end if;
  if p_handicap is not null and (p_handicap < 3.0 or p_handicap > 8.0) then
    raise exception 'Handicaps go from 3.0 to 8.0.';
  end if;
  if p_id is null then
    insert into players (name, team_id, handicap) values (trim(p_name), p_team, coalesce(p_handicap, 5.0)) returning id into v_id;
  else
    update players set name = trim(p_name), team_id = p_team, handicap = coalesce(p_handicap, 5.0)
    where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.admin_remove_player(p_pin text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if exists (select 1 from games where home_p = p_id or away_p = p_id) then
    raise exception 'This player has games on record. Set their team to No team instead, so their stats stay.';
  end if;
  delete from players where id = p_id;
end $$;

create or replace function public.admin_set_season(p_pin text, p_season text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  update league set season = coalesce(trim(p_season), '') where id = 1;
end $$;

create or replace function public.admin_set_rules(
  p_pin text, p_hcp_to text, p_round_points int, p_eb_bonus numeric, p_night_bonus int, p_timeouts int
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  update league set hcp_to = p_hcp_to, round_points = p_round_points, eb_bonus = p_eb_bonus,
    night_bonus = p_night_bonus, timeouts = p_timeouts
  where id = 1;
end $$;

-- Fix one game's handicaps (for example if a player's handicap was wrong on the night).
create or replace function public.admin_set_game_hcp(p_pin text, p_id text, p_home numeric, p_away numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  update games set home_hcp = coalesce(p_home, 0), away_hcp = coalesce(p_away, 0) where id = p_id;
end $$;

create or replace function public.admin_set_min_pct(p_pin text, p_min_pct numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  update league set min_pct = coalesce(p_min_pct, 40) where id = 1;
end $$;

-- Replace a season's schedule with the rows the app built.
create or replace function public.admin_save_schedule(p_pin text, p_season text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  delete from schedule where season = coalesce(p_season, '');
  insert into schedule (season, week, date, home_id, away_id)
  select coalesce(p_season, ''), (r->>'week')::int, (r->>'date')::date, (r->>'home_id')::uuid, nullif(r->>'away_id', '')::uuid
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.admin_set_team_bar(p_pin text, p_id uuid, p_bar text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  update teams set bar = coalesce(trim(p_bar), '') where id = p_id;
end $$;

create or replace function public.admin_delete_night(p_pin text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  delete from nights where id = p_id;
end $$;

-- ---------- Access for the app (reading, and calling the functions above) ----------

grant usage on schema public to anon, authenticated;
grant select on public.league, public.teams, public.players, public.nights, public.games, public.player_history, public.team_history, public.schedule to anon, authenticated;
grant execute on function
  public.start_night(date, uuid, uuid, uuid[], uuid[]),
  public.r5_flip(uuid), public.r5_put(uuid, uuid), public.r5_answer(uuid, uuid), public.r5_cancel(uuid),
  public.set_game_player(text, text, uuid),
  public.check_pin(text),
  public.admin_save_team(text, uuid, text), public.admin_remove_team(text, uuid),
  public.admin_save_player(text, uuid, text, uuid, numeric), public.admin_remove_player(text, uuid),
  public.admin_set_season(text, text), public.admin_set_rules(text, text, int, numeric, int, int),
  public.admin_set_game_hcp(text, text, numeric, numeric), public.admin_delete_night(text, uuid),
  public.admin_set_min_pct(text, numeric),
  public.admin_save_schedule(text, text, jsonb), public.admin_set_team_bar(text, uuid, text)
to anon, authenticated;

-- The PIN helper stays private; the app uses check_pin.
revoke execute on function public.pin_ok(text) from public, anon, authenticated;

-- ---------- Live updates ----------

do $$
declare t text;
begin
  foreach t in array array['league', 'teams', 'players', 'nights', 'games', 'schedule'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Timeouts called during games, with a shared clock ----------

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

-- Table run as a way to win (for leagues set up before it was added).
alter table public.games drop constraint if exists games_end_type_check;
alter table public.games add constraint games_end_type_check check (end_type in ('normal', 'tablerun', 'early8', 'scratch8'));

-- ---------- Dues ----------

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

-- ---------- Season fee ----------

alter table public.dues_paid alter column night_id drop not null;
alter table public.dues_paid add column if not exists season text;
alter table public.dues_paid drop constraint if exists dues_paid_kind_check;
alter table public.dues_paid add constraint dues_paid_kind_check check (kind in ('player', 'team', 'season'));

-- Mark a player's season fee paid or not paid. Needs the league PIN.
create or replace function public.admin_set_season_fee(
  p_pin text, p_season text, p_player uuid, p_amount numeric, p_paid boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare v_id text := 'season:' || coalesce(p_season, '') || ':' || p_player::text;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if p_paid then
    insert into dues_paid (id, night_id, kind, ref_id, amount, season)
    values (v_id, null, 'season', p_player, coalesce(p_amount, 0), coalesce(p_season, ''))
    on conflict (id) do update set amount = excluded.amount, paid_at = now();
  else
    delete from dues_paid where id = v_id;
  end if;
end $$;
grant execute on function public.admin_set_season_fee(text, text, uuid, numeric, boolean) to anon, authenticated;

-- ---------- Your PIN ----------

insert into public.admin_secret (id, pin) values (1, 'CHANGE-ME-1234')  -- CHANGE THIS PIN
on conflict (id) do update set pin = excluded.pin;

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

-- League Night update: ghosts. A team that's short a player can put a ghost in its lineup.
-- The other team picks which of the short team's players plays the ghost's games, at that player's handicap.
-- Those games count in that player's stats and dues like any other game.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

alter table public.nights add column if not exists home_ghost uuid references public.players(id);
alter table public.nights add column if not exists away_ghost uuid references public.players(id);

-- Start a night where either lineup may have a ghost. The ghost's slot holds the player who plays it.
create or replace function public.start_night_ghost(
  p_date date, p_home uuid, p_away uuid, p_home_lineup uuid[], p_away_lineup uuid[],
  p_home_ghost uuid, p_away_ghost uuid
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_side text;
  v_lineup uuid[];
  v_ghost uuid;
  v_distinct int;
  v_times int;
begin
  foreach v_side in array array['home', 'away'] loop
    v_lineup := case when v_side = 'home' then p_home_lineup else p_away_lineup end;
    v_ghost := case when v_side = 'home' then p_home_ghost else p_away_ghost end;
    select count(distinct x) into v_distinct from unnest(v_lineup) x;
    if v_ghost is null then
      if v_distinct <> coalesce(array_length(v_lineup, 1), 0) then
        raise exception 'A player is listed twice in one lineup.';
      end if;
    else
      select count(*) into v_times from unnest(v_lineup) x where x = v_ghost;
      if v_times <> 2 or v_distinct <> 3 then
        raise exception 'Pick which player plays the ghost.';
      end if;
    end if;
  end loop;
  v_id := public.start_night(p_date, p_home, p_away, p_home_lineup, p_away_lineup);
  update nights set home_ghost = p_home_ghost, away_ghost = p_away_ghost where id = v_id;
  return v_id;
end $$;

-- Round 5: the player who plays the ghost may be put up (or answer) twice.
create or replace function public.r5_put(p_night uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n nights;
  k int;
  v_turn text;
  v_allowed int;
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
  v_allowed := case when p_player = (case when v_turn = 'home' then n.home_ghost else n.away_ghost end) then 2 else 1 end;
  if (
    select count(*) from games where night_id = p_night and round = 5
      and (case when v_turn = 'home' then home_p else away_p end) = p_player
  ) >= v_allowed then raise exception 'That player already played in round 5.'; end if;
  update nights set r5_pending = jsonb_build_object('side', v_turn, 'pid', p_player) where id = p_night;
end $$;

create or replace function public.r5_answer(p_night uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n nights;
  k int;
  v_side text;
  v_pid uuid;
  v_allowed int;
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
  v_allowed := case when p_player = (case when v_side = 'home' then n.away_ghost else n.home_ghost end) then 2 else 1 end;
  if (
    select count(*) from games where night_id = p_night and round = 5
      and (case when v_side = 'home' then away_p else home_p end) = p_player
  ) >= v_allowed then raise exception 'That player already played in round 5.'; end if;
  insert into games (id, night_id, round, slot, home_p, away_p, home_hcp, away_hcp)
  select p_night::text || '-5-' || k, p_night, 5, k, h.id, a.id, h.handicap, a.handicap
  from players h, players a
  where h.id = case when v_side = 'home' then v_pid else p_player end
    and a.id = case when v_side = 'home' then p_player else v_pid end;
  update nights set r5_pending = null where id = p_night;
end $$;

grant execute on function public.start_night_ghost(date, uuid, uuid, uuid[], uuid[], uuid, uuid) to anon, authenticated;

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

-- Scorekeeper: each match shows who is keeping score. Players pick their own name on the Tonight page.

alter table public.nights add column if not exists scorekeeper uuid references public.players(id) on delete set null;
grant update (scorekeeper) on public.nights to anon, authenticated;

-- Handicap review: the handicap review allows one change per player for each new match they finish.
-- A makeup match in the same week counts as its own match. Fixing a handicap by hand under Teams and players still works any time.

-- The finished matches already used for a player's last handicap change.
alter table public.players add column if not exists hcp_reviewed_nights uuid[] not null default '{}';

create or replace function public.admin_approve_handicap(p_pin text, p_id uuid, p_handicap numeric) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
  v_nights uuid[];
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  select * into p from players where id = p_id for update;
  if p.id is null then raise exception 'That player was not found.'; end if;
  select coalesce(array_agg(distinct n.id), '{}') into v_nights
  from nights n join games g on g.night_id = n.id
  where n.status = 'final' and g.winner is not null and p_id in (g.home_p, g.away_p);
  if v_nights <@ p.hcp_reviewed_nights then
    raise exception '% needs to finish another match before the next handicap change.', p.name;
  end if;
  if p_handicap is null or p_handicap < 3.0 or p_handicap > 8.0 then raise exception 'Handicaps go from 3.0 to 8.0.'; end if;
  if abs(p_handicap - p.handicap) > 0.3 then raise exception 'A handicap can move 0.3 at most at a time.'; end if;
  update players set handicap = p_handicap, hcp_reviewed_nights = v_nights where id = p_id;
end $$;

grant execute on function public.admin_approve_handicap(text, uuid, numeric) to anon, authenticated;

-- Contacts: a page with the league's officers, the bars and each team's captain.
-- Everyone can read it. Adding, changing and removing contacts needs the league PIN (Admin page).

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('league', 'bar', 'captain')),
  name text not null,
  -- What they do, like League Operator. For officers.
  role text not null default '',
  -- The captain's team.
  team_id uuid references public.teams(id) on delete cascade,
  -- For a bar: the home bar name its teams use, so they're listed under it.
  bar text not null default '',
  address text not null default '',
  phone text not null default '',
  email text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.contacts enable row level security;
drop policy if exists "read contacts" on public.contacts;
create policy "read contacts" on public.contacts for select to anon, authenticated using (true);
revoke all on public.contacts from anon, authenticated;
grant select on public.contacts to anon, authenticated;

create or replace function public.admin_save_contact(
  p_pin text, p_id uuid, p_kind text, p_name text, p_role text, p_team uuid, p_bar text, p_address text, p_phone text, p_email text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Give the contact a name.'; end if;
  if p_kind = 'captain' and p_team is null then raise exception 'Pick the captain''s team.'; end if;
  if p_id is null then
    insert into contacts (kind, name, role, team_id, bar, address, phone, email, sort)
    values (p_kind, trim(p_name), trim(coalesce(p_role, '')), p_team, trim(coalesce(p_bar, '')), trim(coalesce(p_address, '')),
            trim(coalesce(p_phone, '')), trim(coalesce(p_email, '')), (select coalesce(max(sort), 0) + 1 from contacts))
    returning id into v_id;
  else
    update contacts set kind = p_kind, name = trim(p_name), role = trim(coalesce(p_role, '')), team_id = p_team,
      bar = trim(coalesce(p_bar, '')), address = trim(coalesce(p_address, '')), phone = trim(coalesce(p_phone, '')),
      email = trim(coalesce(p_email, ''))
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'That contact was not found.'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.admin_remove_contact(p_pin text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  delete from contacts where id = p_id;
end $$;

grant execute on function public.admin_save_contact(text, uuid, text, text, text, uuid, text, text, text, text),
  public.admin_remove_contact(text, uuid) to anon, authenticated;

-- Clearing dues: dues can be cleared without touching any scores.
-- Matches started before dues_cleared_at owe nothing, and the season fee is cleared for dues_cleared_season.
alter table public.league add column if not exists dues_cleared_at timestamptz;
alter table public.league add column if not exists dues_cleared_season text;

-- Suggestions: a comments and suggestions box. Anyone can send one; reading them needs the league PIN (Admin page).

create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
-- No policies and no grants: nobody can read or write this table directly, only through the functions below.
alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;

create or replace function public.send_suggestion(p_name text, p_message text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_message), '') = '' then raise exception 'Write something first.'; end if;
  if length(p_message) > 2000 then raise exception 'That''s a bit long. Keep it under 2,000 characters.'; end if;
  -- Keeps someone from flooding the box.
  if (select count(*) from suggestions where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'The box is busy right now. Try again in a few minutes.';
  end if;
  insert into suggestions (name, message) values (left(trim(coalesce(p_name, '')), 80), trim(p_message));
end $$;

create or replace function public.admin_suggestions(p_pin text) returns setof public.suggestions
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  return query select * from suggestions order by created_at desc limit 500;
end $$;

create or replace function public.admin_read_suggestion(p_pin text, p_id uuid, p_read boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  update suggestions set read = p_read where id = p_id;
end $$;

create or replace function public.admin_remove_suggestion(p_pin text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pin_ok(p_pin) then raise exception 'Wrong PIN.'; end if;
  delete from suggestions where id = p_id;
end $$;

grant execute on function public.send_suggestion(text, text), public.admin_suggestions(text),
  public.admin_read_suggestion(text, uuid, boolean), public.admin_remove_suggestion(text, uuid) to anon, authenticated;
