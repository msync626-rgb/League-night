-- League Night update: a comments and suggestions box. Anyone can send one; reading them needs the league PIN (Admin page).
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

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
