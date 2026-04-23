-- ═══════════════════════════════════════════════════════════════════════════
-- SkillsHub Team App — Supabase Database Schema
-- ═══════════════════════════════════════════════════════════════════════════
--
-- HOW TO USE THIS FILE:
--   1. Go to your Supabase project dashboard (https://supabase.com)
--   2. Click "SQL Editor" in the left sidebar
--   3. Click "New Query"
--   4. Paste this entire file into the editor
--   5. Click "Run" (or press Cmd/Ctrl + Enter)
--
-- Run this file ONCE when setting up your project for the first time.
-- It creates all the tables, security rules, and triggers the app needs.
-- ═══════════════════════════════════════════════════════════════════════════


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. PROFILES TABLE
--
-- One row per user account. It extends Supabase's built-in auth.users table
-- with extra info like the user's display name and their device's push token.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id              uuid        not null references auth.users on delete cascade,
  email           text        not null,
  full_name       text,
  expo_push_token text,       -- Used to send push notifications to this device
  created_at      timestamptz not null default now(),
  primary key (id)
);

-- Make sure this table shows up in real-time updates
alter publication supabase_realtime add table public.profiles;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. TASKS TABLE
--
-- Each row is one team task. Tasks can be assigned to a team member,
-- have a priority level, a status, and an optional due date.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.tasks (
  id          uuid        not null default gen_random_uuid(),
  title       text        not null,
  description text,
  status      text        not null default 'pending',
  priority    text        not null default 'medium',
  assigned_to uuid        references public.profiles(id) on delete set null,
  created_by  uuid        references public.profiles(id) on delete set null,
  due_date    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  -- These constraints make sure only valid values are stored
  constraint tasks_status_check   check (status   in ('pending', 'in_progress', 'completed')),
  constraint tasks_priority_check check (priority in ('low', 'medium', 'high')),
  -- Explicit FK names so our app can reference them in JOIN queries
  constraint tasks_assigned_to_fkey foreign key (assigned_to) references public.profiles(id) on delete set null,
  constraint tasks_created_by_fkey  foreign key (created_by)  references public.profiles(id) on delete set null
);

-- Enable real-time so everyone gets live updates when tasks change
alter publication supabase_realtime add table public.tasks;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. MEETINGS TABLE
--
-- Each row is one scheduled meeting with a title, time, and optional location.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.meetings (
  id          uuid        not null default gen_random_uuid(),
  title       text        not null,
  description text,
  location    text,
  start_time  timestamptz not null,
  end_time    timestamptz not null,
  created_by  uuid        references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  constraint meetings_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null
);

alter publication supabase_realtime add table public.meetings;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. MEETING ATTENDEES TABLE
--
-- This is a "junction table" that records which team members are attending
-- which meeting. One row = one person attending one meeting.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.meeting_attendees (
  meeting_id uuid not null references public.meetings(id)  on delete cascade,
  user_id    uuid not null references public.profiles(id)  on delete cascade,
  primary key (meeting_id, user_id)   -- Each person can only be listed once per meeting
);

alter publication supabase_realtime add table public.meeting_attendees;


-- ═══════════════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
--
-- Supabase requires you to explicitly say who can read/write each table.
-- This is a security feature — without these policies, nobody can access
-- the tables through the app.
--
-- For this team app, any signed-in team member can do everything.
-- ═══════════════════════════════════════════════════════════════════════════

-- Turn on RLS for every table
alter table public.profiles          enable row level security;
alter table public.tasks             enable row level security;
alter table public.meetings          enable row level security;
alter table public.meeting_attendees enable row level security;

-- Drop policies first so this file is safe to run more than once
drop policy if exists "Team members can view all profiles"          on public.profiles;
drop policy if exists "Users can update own profile"                on public.profiles;
drop policy if exists "Team members have full access to tasks"      on public.tasks;
drop policy if exists "Team members have full access to meetings"   on public.meetings;
drop policy if exists "Team members have full access to meeting_attendees" on public.meeting_attendees;

-- ── Profiles ────────────────────────────────────────────────────────────────

-- Any logged-in user can read all profiles (needed to show team member names)
create policy "Team members can view all profiles"
  on public.profiles
  for select
  to authenticated
  using (true);

-- A user can only update their own profile
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ── Tasks ───────────────────────────────────────────────────────────────────

-- Any logged-in team member can view, create, update, or delete any task
create policy "Team members have full access to tasks"
  on public.tasks
  for all
  to authenticated
  using (true)
  with check (true);

-- ── Meetings ────────────────────────────────────────────────────────────────

create policy "Team members have full access to meetings"
  on public.meetings
  for all
  to authenticated
  using (true)
  with check (true);

-- ── Meeting Attendees ────────────────────────────────────────────────────────

create policy "Team members have full access to meeting_attendees"
  on public.meeting_attendees
  for all
  to authenticated
  using (true)
  with check (true);


-- ═══════════════════════════════════════════════════════════════════════════
-- TRIGGER: Auto-create a profile when a new user signs up
--
-- When someone registers with Supabase Auth, this trigger automatically
-- creates a matching row in the profiles table with their email and name.
-- This happens in the database, so the app doesn't need to do it manually.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer   -- Run as the DB owner so it can write to profiles
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    -- The full_name comes from the signUp() call in our app
    new.raw_user_meta_data ->> 'full_name'
  );
  return new;
end;
$$;

-- Drop the trigger if it already exists (safe to re-run this file)
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute procedure public.handle_new_user();


-- ═══════════════════════════════════════════════════════════════════════════
-- Done! Your database is ready.
-- Next steps:
--   1. Copy .env.example to .env in the project root
--   2. Fill in your Supabase URL and anon key from:
--      Supabase Dashboard → Settings → API
--   3. Run: npm install
--   4. Run: npx expo start
-- ═══════════════════════════════════════════════════════════════════════════
