-- Sport-TV-Plan: Datenbank einrichten
-- In Supabase: links "SQL Editor" -> "New query" -> alles hier einfügen -> "Run"

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null,
  title text not null,
  start_at timestamptz not null,
  info text,
  lead_minutes int not null default 15,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index if not exists reminders_due on public.reminders (start_at) where sent_at is null;

alter table public.profiles enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminders enable row level security;

-- Jeder sieht und ändert nur seine eigenen Daten
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all
  using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own subscriptions" on public.push_subscriptions;
create policy "own subscriptions" on public.push_subscriptions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Zugriffsrechte (neue Supabase-Projekte vergeben diese nicht mehr automatisch)
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.profiles, public.reminders, public.push_subscriptions to authenticated;
grant all on public.profiles, public.reminders, public.push_subscriptions to service_role;
