-- Gruppen für Familie/Freunde: "Wer schaut was?"
-- Einmal im Supabase SQL-Editor ausführen (Run). Kann gefahrlos mehrfach ausgeführt werden.

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.watching (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null,
  title text not null,
  start_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.watching enable row level security;

-- Hilfsfunktionen (security definer, damit die Regeln sich nicht selbst abfragen)
create or replace function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

create or replace function public.shares_group(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- Gruppe anlegen (man ist sofort Mitglied) und per Code beitreten
create or replace function public.create_group(p_name text, p_display text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g groups; c text;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  loop
    c := upper(substr(md5(random()::text), 1, 6));
    exit when not exists (select 1 from groups where code = c);
  end loop;
  insert into groups (name, code, created_by) values (p_name, c, auth.uid()) returning * into g;
  insert into group_members (group_id, user_id, display_name) values (g.id, auth.uid(), p_display);
  return g;
end $$;

create or replace function public.join_group(p_code text, p_display text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  select * into g from groups where code = upper(trim(p_code));
  if g.id is null then raise exception 'Gruppe nicht gefunden'; end if;
  insert into group_members (group_id, user_id, display_name) values (g.id, auth.uid(), p_display)
    on conflict (group_id, user_id) do update set display_name = excluded.display_name;
  return g;
end $$;

-- Regeln
drop policy if exists "groups: Mitglieder lesen" on public.groups;
create policy "groups: Mitglieder lesen" on public.groups for select using (public.is_group_member(id));
drop policy if exists "groups: Ersteller löscht" on public.groups;
create policy "groups: Ersteller löscht" on public.groups for delete using (created_by = auth.uid());

drop policy if exists "members: Mitglieder lesen" on public.group_members;
create policy "members: Mitglieder lesen" on public.group_members for select using (public.is_group_member(group_id));
drop policy if exists "members: selbst austreten" on public.group_members;
create policy "members: selbst austreten" on public.group_members for delete using (user_id = auth.uid());

drop policy if exists "watching: eigene und Gruppe lesen" on public.watching;
create policy "watching: eigene und Gruppe lesen" on public.watching for select using (user_id = auth.uid() or public.shares_group(user_id));
drop policy if exists "watching: eigene schreiben" on public.watching;
create policy "watching: eigene schreiben" on public.watching for insert with check (user_id = auth.uid());
drop policy if exists "watching: eigene löschen" on public.watching;
create policy "watching: eigene löschen" on public.watching for delete using (user_id = auth.uid());

grant select, delete on public.groups to authenticated;
grant select, delete on public.group_members to authenticated;
grant select, insert, delete on public.watching to authenticated;
grant execute on function public.create_group(text, text), public.join_group(text, text), public.is_group_member(uuid), public.shares_group(uuid) to authenticated;
revoke execute on function public.create_group(text, text), public.join_group(text, text) from anon;
