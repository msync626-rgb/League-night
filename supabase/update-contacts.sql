-- League Night update: a Contacts page with the league's officers, the bars and each team's captain.
-- Everyone can read it. Adding, changing and removing contacts needs the league PIN (Admin page).
-- Safe to run more than once. Run this on an existing league instead of re-running schema.sql (which resets the PIN).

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
