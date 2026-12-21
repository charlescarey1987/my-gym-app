-- Gym Buddy: tables for syncing across devices.
-- Run this once in the Supabase dashboard: SQL Editor > New query > paste > Run.
--
-- One shared household login = one auth user. Every row carries that user's id
-- in household_id, and row-level security (RLS) only lets a user touch rows
-- where household_id = their own id. Rows are never hard-deleted: deleted_at is
-- set instead, so a deletion can sync to the other devices.

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now(); -- server clock, so "changed since" is reliable
  return new;
end $$;

create table public.profiles (
  id uuid primary key,
  household_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  colour text not null check (colour ~ '^#[0-9a-fA-F]{6}$'),
  photo text,
  weight_unit text check (weight_unit in ('kg', 'lb')),
  distance_unit text check (distance_unit in ('km', 'mi')),
  pin_hash text,
  pin_salt text,
  shared boolean not null default true,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.exercises (
  id uuid primary key,
  household_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  type text not null check (type in ('cardio', 'weights', 'bodyweight')),
  is_custom boolean not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.entries (
  id uuid primary key,
  household_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid not null,
  exercise_id uuid not null,
  type text not null check (type in ('cardio', 'weights', 'bodyweight')),
  date date not null,
  notes text check (char_length(notes) <= 200),
  distance_km double precision,
  duration_min double precision,
  difficulty integer check (difficulty between 1 and 10),
  weight_kg double precision,
  reps integer,
  sets integer,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.templates (
  id uuid primary key,
  household_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid not null,
  name text not null check (char_length(name) between 1 and 40),
  exercise_ids uuid[] not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- For "give me everything changed since X" pulls.
create index on public.profiles (household_id, updated_at);
create index on public.exercises (household_id, updated_at);
create index on public.entries (household_id, updated_at);
create index on public.templates (household_id, updated_at);

do $$
declare t text;
begin
  foreach t in array array['profiles', 'exercises', 'entries', 'templates'] loop
    execute format('create trigger set_updated_at before insert or update on public.%I
                    for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy household_rows on public.%I for all to authenticated
                    using (household_id = auth.uid()) with check (household_id = auth.uid())', t);
  end loop;
end $$;

-- Newer Supabase projects don't give the signed-in role access to tables made
-- with SQL, so grant it. (RLS above still limits each user to their own rows;
-- the anonymous role gets nothing.)
grant select, insert, update, delete on
  public.profiles, public.exercises, public.entries, public.templates
  to authenticated;
