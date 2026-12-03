-- Nexora-Edu Complete Supabase Schema Setup
-- Target Project: iyixnwhwbsthrmwqrwax (https://iyixnwhwbsthrmwqrwax.supabase.co)
-- Run this once in Supabase Dashboard -> SQL Editor

-- 1. PROFILES TABLE
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  updated_at timestamptz default now(),
  username text unique check (username is null or char_length(username) >= 3),
  full_name text,
  avatar_url text,
  website text,
  school text,
  college text,
  phone_number text,
  bio text,
  address text,
  skills text[],
  linkedin_url text,
  profile_picture_url text,
  sector text,
  stream text,
  sub_path text,
  banner_theme text default 'cyber-neon',
  banner_url text
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. VAULT ITEMS TABLE (supports UUIDs and thread_* fallback IDs)
create table if not exists public.vault_items (
  id text primary key default gen_random_uuid()::text,
  user_id uuid references auth.users(id) on delete cascade,
  student_name text,
  name text not null,
  category text not null,
  file_type text default 'text/plain',
  file_url text,
  size text default '12 KB',
  date text default (current_date)::text,
  content text,
  ai_classified boolean default true,
  created_at timestamptz default now()
);

alter table public.vault_items enable row level security;

drop policy if exists "Users can select own vault items" on public.vault_items;
create policy "Users can select own vault items"
  on public.vault_items for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own vault items" on public.vault_items;
create policy "Users can insert own vault items"
  on public.vault_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own vault items" on public.vault_items;
create policy "Users can update own vault items"
  on public.vault_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own vault items" on public.vault_items;
create policy "Users can delete own vault items"
  on public.vault_items for delete
  using (auth.uid() = user_id);

-- 3. NEXUS AI CHAT THREADS TABLE
create table if not exists public.nexus_chat_threads (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Chat Session',
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz default now()
);

alter table public.nexus_chat_threads enable row level security;

drop policy if exists "Users can select own chat threads" on public.nexus_chat_threads;
create policy "Users can select own chat threads"
  on public.nexus_chat_threads for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own chat threads" on public.nexus_chat_threads;
create policy "Users can insert own chat threads"
  on public.nexus_chat_threads for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own chat threads" on public.nexus_chat_threads;
create policy "Users can update own chat threads"
  on public.nexus_chat_threads for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own chat threads" on public.nexus_chat_threads;
create policy "Users can delete own chat threads"
  on public.nexus_chat_threads for delete
  using (auth.uid() = user_id);

-- 4. COLLEGE APPLICATIONS TABLE
create table if not exists public.college_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  student_name text not null,
  email text not null,
  phone text,
  college_name text not null,
  branch text not null,
  score_rank text,
  admission_category text,
  token text not null,
  created_at timestamptz default now()
);

alter table public.college_applications enable row level security;

drop policy if exists "Users can select own applications" on public.college_applications;
create policy "Users can select own applications"
  on public.college_applications for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own applications" on public.college_applications;
create policy "Users can insert own applications"
  on public.college_applications for insert
  with check (auth.uid() = user_id);

-- 5. COLLEGES DIRECTORY TABLE (optional public catalog)
create table if not exists public.colleges (
  id text primary key,
  name text not null,
  "shortName" text,
  sector text not null,
  rating numeric not null,
  location text not null,
  "matchRate" integer not null,
  mission text not null,
  perks text[] not null,
  requirements text not null,
  description text not null
);

alter table public.colleges enable row level security;

drop policy if exists "Allow public read access" on public.colleges;
create policy "Allow public read access"
  on public.colleges for select
  using (true);

-- 6. AUTH TRIGGERS (auto-confirm email + auto-create profile row)
create or replace function public.auto_confirm_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.email_confirmed_at = coalesce(new.email_confirmed_at, now());
  return new;
end;
$$;

drop trigger if exists on_auth_user_auto_confirm on auth.users;
create trigger on_auth_user_auto_confirm
  before insert on auth.users
  for each row execute function public.auto_confirm_user();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do update set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 7. ENABLE SUPABASE REALTIME FOR CROSS-DEVICE SYNC
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vault_items'
  ) then
    alter publication supabase_realtime add table public.vault_items;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'nexus_chat_threads'
  ) then
    alter publication supabase_realtime add table public.nexus_chat_threads;
  end if;
end $$;
