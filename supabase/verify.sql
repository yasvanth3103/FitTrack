-- FitTrack: read-only verification queries. Changes nothing.
-- Run in Supabase SQL Editor after migration 002 to confirm the setup.

-- 1. Every FitTrack table exists and has Row Level Security enabled (expect rls_enabled = true for all 9).
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('profiles','workout_sessions','workout_exercises','workout_sets','exercises',
                    'food_entries','body_measurements','daily_habits','progress_photos')
order by 1;

-- 2. Policies per table (expect 4 per user table: select/insert/update/delete; profiles has 3).
select tablename, count(*) as policies, string_agg(cmd, ', ' order by cmd) as commands
from pg_policies where schemaname = 'public' group by tablename order by 1;

-- 3. Storage bucket is private with a 5 MB limit and image types only.
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'fittrack-progress';

-- 4. Storage policies restrict access to the user's own folder (expect 4 rows).
select policyname, cmd from pg_policies
where schemaname = 'storage' and tablename = 'objects' and policyname like 'progress_photos_%' order by 1;

-- 5. Built-in exercises seeded (expect 15).
select count(*) as built_in_exercises from public.exercises where user_id is null;

-- 6. Atomic save function exists and is SECURITY INVOKER (expect security_definer = false).
select p.proname, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'save_workout_exercises';
