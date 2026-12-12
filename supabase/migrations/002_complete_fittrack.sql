-- =====================================================================
-- FitTrack migration 002 — complete workout tracker, exercise catalogue,
-- extended body measurements, habit targets, food times, photo metadata.
--
-- Run AFTER supabase/schema.sql (migration 001).
-- Safe to run more than once. It only ADDS tables, columns, constraints,
-- indexes, policies and functions. It never drops tables or deletes rows.
-- Paste the whole file into Supabase Dashboard > SQL Editor and click Run.
-- =====================================================================

begin;

-- Helper: add a CHECK constraint only if it does not exist yet.
create or replace function pg_temp.add_check(tbl text, cname text, expr text)
returns void language plpgsql as $$
begin
  if not exists (select 1 from pg_constraint where conname = cname and conrelid = tbl::regclass) then
    -- NOT VALID: enforced for all new/updated rows, existing rows are left untouched.
    execute format('alter table %s add constraint %I check (%s) not valid', tbl, cname, expr);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- profiles: daily habit targets
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists water_target_ml integer not null default 2500,
  add column if not exists sleep_target_hours numeric(4,1) not null default 8,
  add column if not exists step_target integer not null default 10000;
select pg_temp.add_check('public.profiles', 'profiles_water_target_range', 'water_target_ml between 250 and 15000');
select pg_temp.add_check('public.profiles', 'profiles_sleep_target_range', 'sleep_target_hours between 1 and 24');
select pg_temp.add_check('public.profiles', 'profiles_step_target_range', 'step_target between 100 and 200000');

-- ---------------------------------------------------------------------
-- workout_sessions: name, status, completion, updated_at
-- ---------------------------------------------------------------------
alter table public.workout_sessions
  add column if not exists name text,
  add column if not exists status text not null default 'completed',
  add column if not exists completed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
select pg_temp.add_check('public.workout_sessions', 'workout_sessions_status_valid', $c$status in ('in_progress','completed')$c$);
select pg_temp.add_check('public.workout_sessions', 'workout_sessions_name_length', 'name is null or length(trim(name)) between 1 and 80');
-- Backfill (non-destructive): existing sessions were logged as finished.
update public.workout_sessions set name = workout_type where name is null;
update public.workout_sessions set completed_at = created_at where status = 'completed' and completed_at is null;

-- ---------------------------------------------------------------------
-- exercises: catalogue. user_id NULL = built-in exercise visible to all.
-- ---------------------------------------------------------------------
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  muscle_group text not null check (muscle_group in
    ('Chest','Back','Shoulders','Biceps','Triceps','Legs','Glutes','Calves','Core','Full Body','Cardio','Other')),
  equipment text not null default 'Other' check (equipment in
    ('Barbell','Dumbbell','Machine','Cable','Bodyweight','Kettlebell','Band','Other')),
  category text not null default 'Compound' check (category in
    ('Compound','Isolation','Core','Cardio','Mobility')),
  description text check (description is null or length(description) <= 1000),
  instructions text check (instructions is null or length(instructions) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists exercises_owner_name_uidx
  on public.exercises (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(name)));
create index if not exists exercises_user_idx on public.exercises(user_id);

insert into public.exercises (user_id, name, muscle_group, equipment, category, description, instructions) values
  (null, 'Bench Press', 'Chest', 'Barbell', 'Compound', 'Flat barbell press for chest, shoulders and triceps.', 'Lower the bar to mid-chest with control, then press up until arms are straight.'),
  (null, 'Incline Dumbbell Press', 'Chest', 'Dumbbell', 'Compound', 'Incline press emphasising the upper chest.', 'Set the bench to 30–45°. Press the dumbbells up and slightly together.'),
  (null, 'Squats', 'Legs', 'Barbell', 'Compound', 'Back squat for quads, glutes and core.', 'Brace, sit down between your hips to at least parallel, drive up through mid-foot.'),
  (null, 'Deadlifts', 'Back', 'Barbell', 'Compound', 'Conventional deadlift for the posterior chain.', 'Keep a neutral spine, push the floor away and lock out hips and knees together.'),
  (null, 'Shoulder Press', 'Shoulders', 'Dumbbell', 'Compound', 'Overhead press for the deltoids and triceps.', 'Press overhead without arching your lower back; lower to shoulder height.'),
  (null, 'Lateral Raises', 'Shoulders', 'Dumbbell', 'Isolation', 'Side raise for the lateral deltoids.', 'Raise the dumbbells out to the side to shoulder height with a slight elbow bend.'),
  (null, 'Lat Pulldown', 'Back', 'Cable', 'Compound', 'Vertical pull for the lats.', 'Pull the bar to your upper chest, leading with the elbows; control the return.'),
  (null, 'Seated Cable Row', 'Back', 'Cable', 'Compound', 'Horizontal pull for mid-back and lats.', 'Sit tall, pull the handle to your stomach and squeeze your shoulder blades.'),
  (null, 'Bicep Curls', 'Biceps', 'Dumbbell', 'Isolation', 'Elbow flexion for the biceps.', 'Keep elbows by your sides and curl without swinging.'),
  (null, 'Tricep Pushdowns', 'Triceps', 'Cable', 'Isolation', 'Elbow extension for the triceps.', 'Keep elbows tucked and extend fully at the bottom.'),
  (null, 'Leg Press', 'Legs', 'Machine', 'Compound', 'Machine press for quads and glutes.', 'Lower the sled until knees reach about 90°, then press without locking knees hard.'),
  (null, 'Leg Curls', 'Legs', 'Machine', 'Isolation', 'Knee flexion for the hamstrings.', 'Curl the pad towards your glutes and lower slowly.'),
  (null, 'Calf Raises', 'Calves', 'Machine', 'Isolation', 'Ankle extension for the calves.', 'Rise onto the balls of your feet, pause, then lower into a full stretch.'),
  (null, 'Plank', 'Core', 'Bodyweight', 'Core', 'Isometric core hold. Log seconds held as reps.', 'Keep a straight line from head to heels; brace your abs and glutes.'),
  (null, 'Crunches', 'Core', 'Bodyweight', 'Core', 'Spinal flexion for the abdominals.', 'Curl your shoulders off the floor using your abs, not your neck.')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- workout_exercises and workout_sets
-- ---------------------------------------------------------------------
create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  sort_order integer not null default 0 check (sort_order between 0 and 500),
  notes text check (notes is null or length(notes) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists workout_exercises_session_idx on public.workout_exercises(workout_session_id, sort_order);
create index if not exists workout_exercises_user_idx on public.workout_exercises(user_id);
create index if not exists workout_exercises_exercise_idx on public.workout_exercises(exercise_id);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  set_number integer not null check (set_number between 1 and 100),
  weight_kg numeric(6,2) not null default 0 check (weight_kg between 0 and 1000),
  reps integer not null default 0 check (reps between 0 and 1000),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workout_exercise_id, set_number)
);
create index if not exists workout_sets_user_idx on public.workout_sets(user_id);

-- ---------------------------------------------------------------------
-- body_measurements: height, neck, body fat, updated_at
-- ---------------------------------------------------------------------
alter table public.body_measurements
  add column if not exists height_cm numeric(5,1),
  add column if not exists neck_cm numeric(5,1),
  add column if not exists body_fat_pct numeric(4,1),
  add column if not exists updated_at timestamptz not null default now();
select pg_temp.add_check('public.body_measurements', 'body_measurements_height_range', 'height_cm is null or height_cm between 50 and 272');
select pg_temp.add_check('public.body_measurements', 'body_measurements_neck_range', 'neck_cm is null or neck_cm between 10 and 100');
select pg_temp.add_check('public.body_measurements', 'body_measurements_body_fat_range', 'body_fat_pct is null or body_fat_pct between 2 and 75');

-- ---------------------------------------------------------------------
-- food_entries: time eaten, updated_at
-- ---------------------------------------------------------------------
alter table public.food_entries
  add column if not exists eaten_at time,
  add column if not exists updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------
-- progress_photos: file metadata
-- ---------------------------------------------------------------------
alter table public.progress_photos
  add column if not exists content_type text,
  add column if not exists size_bytes integer;
select pg_temp.add_check('public.progress_photos', 'progress_photos_content_type_valid', $c$content_type is null or content_type in ('image/jpeg','image/png','image/webp')$c$);
select pg_temp.add_check('public.progress_photos', 'progress_photos_size_range', 'size_bytes is null or size_bytes between 1 and 5242880');
select pg_temp.add_check('public.progress_photos', 'progress_photos_path_owner', $c$split_part(storage_path, '/', 1) = user_id::text$c$);

-- ---------------------------------------------------------------------
-- updated_at triggers (function created in schema.sql)
-- ---------------------------------------------------------------------
drop trigger if exists workout_sessions_updated_at on public.workout_sessions;
create trigger workout_sessions_updated_at before update on public.workout_sessions
for each row execute procedure public.set_updated_at();
drop trigger if exists exercises_updated_at on public.exercises;
create trigger exercises_updated_at before update on public.exercises
for each row execute procedure public.set_updated_at();
drop trigger if exists body_measurements_updated_at on public.body_measurements;
create trigger body_measurements_updated_at before update on public.body_measurements
for each row execute procedure public.set_updated_at();
drop trigger if exists food_entries_updated_at on public.food_entries;
create trigger food_entries_updated_at before update on public.food_entries
for each row execute procedure public.set_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security for new tables
-- ---------------------------------------------------------------------
alter table public.exercises enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

-- exercises: everyone signed in can read built-ins; only owners touch their own.
drop policy if exists exercises_select_visible on public.exercises;
create policy exercises_select_visible on public.exercises for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
drop policy if exists exercises_insert_own on public.exercises;
create policy exercises_insert_own on public.exercises for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists exercises_update_own on public.exercises;
create policy exercises_update_own on public.exercises for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists exercises_delete_own on public.exercises;
create policy exercises_delete_own on public.exercises for delete to authenticated
  using (user_id = (select auth.uid()));

-- workout_exercises: owner only, and the parent workout + exercise must be the user's (or built-in).
drop policy if exists workout_exercises_select_own on public.workout_exercises;
create policy workout_exercises_select_own on public.workout_exercises for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_exercises_insert_own on public.workout_exercises;
create policy workout_exercises_insert_own on public.workout_exercises for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = workout_session_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
drop policy if exists workout_exercises_update_own on public.workout_exercises;
create policy workout_exercises_update_own on public.workout_exercises for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = workout_session_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
drop policy if exists workout_exercises_delete_own on public.workout_exercises;
create policy workout_exercises_delete_own on public.workout_exercises for delete to authenticated
  using (user_id = (select auth.uid()));

-- workout_sets: owner only, and the parent workout exercise must be the user's.
drop policy if exists workout_sets_select_own on public.workout_sets;
create policy workout_sets_select_own on public.workout_sets for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists workout_sets_insert_own on public.workout_sets;
create policy workout_sets_insert_own on public.workout_sets for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workout_exercises we where we.id = workout_exercise_id and we.user_id = (select auth.uid()))
  );
drop policy if exists workout_sets_update_own on public.workout_sets;
create policy workout_sets_update_own on public.workout_sets for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workout_exercises we where we.id = workout_exercise_id and we.user_id = (select auth.uid()))
  );
drop policy if exists workout_sets_delete_own on public.workout_sets;
create policy workout_sets_delete_own on public.workout_sets for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.exercises, public.workout_exercises, public.workout_sets to authenticated;

-- ---------------------------------------------------------------------
-- Atomic save of a workout's exercises and sets.
-- SECURITY INVOKER: runs as the calling user, so every RLS policy above
-- still applies. The whole function body is one transaction: either all
-- exercises and sets are saved, or nothing changes.
-- ---------------------------------------------------------------------
create or replace function public.save_workout_exercises(p_workout_id uuid, p_exercises jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ex jsonb;
  v_set jsonb;
  v_we_id uuid;
  v_order integer := 0;
  v_set_no integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.workout_sessions where id = p_workout_id and user_id = v_uid) then
    raise exception 'Workout not found' using errcode = 'P0002';
  end if;
  if p_exercises is null or jsonb_typeof(p_exercises) <> 'array' then
    raise exception 'Exercises must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_exercises) > 50 then
    raise exception 'A workout can contain at most 50 exercises' using errcode = '22023';
  end if;

  delete from public.workout_exercises where workout_session_id = p_workout_id and user_id = v_uid;

  for v_ex in select value from jsonb_array_elements(p_exercises) loop
    insert into public.workout_exercises (user_id, workout_session_id, exercise_id, sort_order, notes)
    values (v_uid, p_workout_id, (v_ex->>'exercise_id')::uuid, v_order, nullif(trim(coalesce(v_ex->>'notes', '')), ''))
    returning id into v_we_id;

    v_set_no := 0;
    for v_set in select value from jsonb_array_elements(coalesce(v_ex->'sets', '[]'::jsonb)) loop
      v_set_no := v_set_no + 1;
      insert into public.workout_sets (user_id, workout_exercise_id, set_number, weight_kg, reps, completed)
      values (
        v_uid, v_we_id, v_set_no,
        coalesce((v_set->>'weight_kg')::numeric, 0),
        coalesce((v_set->>'reps')::integer, 0),
        coalesce((v_set->>'completed')::boolean, false)
      );
    end loop;
    v_order := v_order + 1;
  end loop;

  update public.workout_sessions set updated_at = now() where id = p_workout_id and user_id = v_uid;
end;
$$;

revoke all on function public.save_workout_exercises(uuid, jsonb) from public, anon;
grant execute on function public.save_workout_exercises(uuid, jsonb) to authenticated;

commit;

-- Ask the Data API to pick up the new tables/columns immediately.
notify pgrst, 'reload schema';
