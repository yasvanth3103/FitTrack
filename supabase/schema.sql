-- FitTrack database schema
-- Run this entire file in Supabase Dashboard > SQL Editor.
-- All user-owned tables use auth.uid() row-level security.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  goal_weight_kg numeric(6,2) check (goal_weight_kg is null or goal_weight_kg > 0),
  daily_calorie_target integer not null default 2200 check (daily_calorie_target between 500 and 10000),
  daily_protein_target_g integer not null default 140 check (daily_protein_target_g between 0 and 1000),
  daily_carbs_target_g integer not null default 220 check (daily_carbs_target_g between 0 and 1500),
  daily_fat_target_g integer not null default 70 check (daily_fat_target_g between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  performed_on date not null default current_date,
  workout_type text not null check (length(trim(workout_type)) between 1 and 60),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 1440),
  notes text check (notes is null or length(notes) <= 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  eaten_on date not null default current_date,
  meal_type text not null check (meal_type in ('Breakfast','Lunch','Snacks','Dinner')),
  food_name text not null check (length(trim(food_name)) between 1 and 160),
  quantity numeric(8,2) not null default 1 check (quantity > 0),
  quantity_unit text not null default 'serving' check (length(quantity_unit) <= 40),
  calories numeric(9,2) not null default 0 check (calories >= 0),
  protein_g numeric(8,2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(8,2) not null default 0 check (carbs_g >= 0),
  fat_g numeric(8,2) not null default 0 check (fat_g >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg numeric(6,2) check (weight_kg is null or weight_kg between 20 and 500),
  chest_cm numeric(6,2) check (chest_cm is null or chest_cm between 20 and 250),
  waist_cm numeric(6,2) check (waist_cm is null or waist_cm between 20 and 250),
  hips_cm numeric(6,2) check (hips_cm is null or hips_cm between 20 and 250),
  arm_cm numeric(6,2) check (arm_cm is null or arm_cm between 5 and 100),
  thigh_cm numeric(6,2) check (thigh_cm is null or thigh_cm between 10 and 150),
  notes text check (notes is null or length(notes) <= 2000),
  created_at timestamptz not null default now(),
  unique(user_id, measured_on)
);

create table if not exists public.daily_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tracked_on date not null default current_date,
  water_ml integer not null default 0 check (water_ml between 0 and 15000),
  sleep_hours numeric(4,1) check (sleep_hours is null or sleep_hours between 0 and 24),
  steps integer check (steps is null or steps between 0 and 200000),
  notes text check (notes is null or length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, tracked_on)
);

create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  taken_on date not null default current_date,
  storage_path text not null,
  caption text check (caption is null or length(caption) <= 500),
  created_at timestamptz not null default now(),
  unique(user_id, storage_path)
);

create index if not exists workout_sessions_user_date_idx on public.workout_sessions(user_id, performed_on desc);
create index if not exists food_entries_user_date_idx on public.food_entries(user_id, eaten_on desc);
create index if not exists body_measurements_user_date_idx on public.body_measurements(user_id, measured_on desc);
create index if not exists daily_habits_user_date_idx on public.daily_habits(user_id, tracked_on desc);
create index if not exists progress_photos_user_date_idx on public.progress_photos(user_id, taken_on desc);

-- Automatically create a profile when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Keep updated_at fresh on profile/habit edits.
create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute procedure public.set_updated_at();

drop trigger if exists daily_habits_updated_at on public.daily_habits;
create trigger daily_habits_updated_at before update on public.daily_habits
for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.food_entries enable row level security;
alter table public.body_measurements enable row level security;
alter table public.daily_habits enable row level security;
alter table public.progress_photos enable row level security;

-- Policies are scoped to the authenticated owner.
drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_insert_own" on public.profiles;
create policy "profile_insert_own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['workout_sessions','food_entries','body_measurements','daily_habits','progress_photos']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete_own', t);
  end loop;
end $$;

-- Private bucket for progress photos (5 MB per image; common image formats only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fittrack-progress', 'fittrack-progress', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "progress_photos_read_own" on storage.objects;
create policy "progress_photos_read_own" on storage.objects
for select to authenticated using (bucket_id = 'fittrack-progress' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "progress_photos_insert_own" on storage.objects;
create policy "progress_photos_insert_own" on storage.objects
for insert to authenticated with check (bucket_id = 'fittrack-progress' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "progress_photos_update_own" on storage.objects;
create policy "progress_photos_update_own" on storage.objects
for update to authenticated using (bucket_id = 'fittrack-progress' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'fittrack-progress' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "progress_photos_delete_own" on storage.objects;
create policy "progress_photos_delete_own" on storage.objects
for delete to authenticated using (bucket_id = 'fittrack-progress' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Optional: ensure authenticated users can use the tables through the Data API.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.workout_sessions, public.food_entries,
  public.body_measurements, public.daily_habits, public.progress_photos to authenticated;
grant select, insert, update on public.profiles to authenticated;
