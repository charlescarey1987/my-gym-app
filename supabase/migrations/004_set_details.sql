-- Weights exercises can now have a different weight and reps in each set,
-- e.g. 60 kg x 10, 70 kg x 8.
-- Run this once in the Supabase SQL editor BEFORE the new version of the app
-- goes live (without it, workouts can't sync). Safe to run again. Existing
-- workouts are not changed: empty means every set was the same.

alter table public.entries add column if not exists set_details jsonb;

notify pgrst, 'reload schema';
