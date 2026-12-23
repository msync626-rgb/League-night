-- League Night update: the handicap review allows one change per player for each new match they finish.
-- A makeup match in the same week counts as its own match. Fixing a handicap by hand under Teams and players still works any time.
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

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
