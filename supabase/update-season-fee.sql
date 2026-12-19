-- League Night update: a season fee each player pays once a season to play in the league ($10), on top of $3 a game.
-- Safe to run more than once. Needs update-dues.sql first.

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
