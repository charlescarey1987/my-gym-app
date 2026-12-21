-- Cardio "difficulty" is now the machine's difficulty setting, 1 to 100
-- (it used to be 1 to 10). Run this once in the Supabase SQL editor.
-- Existing entries (1 to 10) stay valid.

alter table public.entries drop constraint if exists entries_difficulty_check;
alter table public.entries
  add constraint entries_difficulty_check check (difficulty between 1 and 100);
