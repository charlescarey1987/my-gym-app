-- Results of the physical tests on the Test/Tools page (sit-ups, 1.5 mile run,
-- grip strength...).
-- Run this once in the Supabase SQL editor BEFORE the new version of the app
-- goes live (without it, nothing can sync). Safe to run again. Nothing that is
-- already saved is changed.

begin;

create table if not exists public.test_results (
  id uuid primary key,
  household_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid not null,
  test text not null check (char_length(test) between 1 and 40),
  date date not null,
  value double precision not null check (value > 0), -- reps, seconds, kg or cm, depending on the test
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists test_results_household_id_updated_at_idx on public.test_results (household_id, updated_at);

drop trigger if exists set_updated_at on public.test_results;
create trigger set_updated_at before insert or update on public.test_results
  for each row execute function public.set_updated_at();

-- Each account only reaches its own rows, and a blocked account none.
alter table public.test_results enable row level security;
drop policy if exists household_rows on public.test_results;
create policy household_rows on public.test_results for all to authenticated
  using (household_id = auth.uid()) with check (household_id = auth.uid());
drop policy if exists not_blocked on public.test_results;
create policy not_blocked on public.test_results as restrictive for all to authenticated
  using (not (select public.is_blocked())) with check (not (select public.is_blocked()));

revoke all on public.test_results from anon;
grant select, insert, update, delete on public.test_results to authenticated;

commit;

notify pgrst, 'reload schema';
