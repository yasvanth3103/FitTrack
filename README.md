# FitTrack

A personal fitness tracker. It covers workouts (set by set, with personal records), nutrition, body measurements, progress photos and daily habits. It's built with React, TypeScript, Vite, Supabase and Recharts.

All data is stored in Supabase PostgreSQL and protected by Row Level Security, so each signed-in user can only read and change their own records. Progress photos are kept in a private Storage bucket and shown through signed links that expire after an hour.

## Features

| Area | What you can do |
|---|---|
| **Dashboard** | See current weight, starting weight, weight change, workouts in the period and this week, today's calories, protein and water, and average sleep. Charts show weight, workout frequency, training volume, calorie intake and macro split. Recent workouts, food, measurements and photos are listed. Filter by 7, 30 or 90 days, or a custom range. |
| **Workouts** | Create, edit and delete workouts (name, type, date, duration, notes). Add several exercises and log each set's weight, reps and whether it was done. Save progress and come back to an unfinished workout later, then mark it complete. Browse history with date and status filters. |
| **Exercise catalogue** | 15 built-in exercises (muscle group, equipment, category, description, instructions), plus your own custom exercises. |
| **Personal records** | Max weight, previous best, max reps, estimated one-rep max (Epley formula, 1–12 reps) and last session, each with its date. Only completed sets with at least one rep count. |
| **Workout analytics** | Total workouts, this week, total volume (weight × reps over completed sets) and average duration. Weekly and monthly trends, sets per muscle group, and per-exercise performance history. |
| **Nutrition** | Breakfast, lunch, snacks and dinner entries: food name, serving size and unit, calories, protein, carbs, fat, date and time. Add, edit and delete. Daily totals, remaining calories against your goal, a 7-day overview and macro split. |
| **Body progress** | Weight, height, chest, waist, hips, arm, thigh, neck and body fat %. Add, edit and delete entries (one per date). History table, weight chart, latest-vs-previous comparison, and BMI (shown only when both height and weight are known). |
| **Progress photos** | Upload JPG, PNG or WebP files up to 5 MB, with a progress bar. Add a date and notes, browse a gallery with a date filter, view photos full size and delete them. |
| **Habits** | Water, sleep and steps for each day, with notes. Quick water buttons, your own targets, a daily completion percentage, a weekly chart and history. Only one entry is kept per day. |
| **Profile & Settings** | Nutrition and habit goals, goal weight, password change, and a JSON export of your data. |

## Tech stack

React 18 · TypeScript (strict) · Vite 6 · Tailwind CSS 4 (imported; components are styled in `src/styles.css`) · Supabase (Auth, PostgreSQL, Storage) · Recharts · Lucide React · date-fns · Vitest

## Folder structure

```
src/
  App.tsx                  Sign-in gate, data provider, routing between pages
  main.tsx                 Entry point
  supabase.ts              Supabase client and configuration checks
  types.ts                 Shared domain types
  styles.css               Light theme design system
  components/
    common/                Card, Metric, Field, Tabs, Modal, ConfirmDialog, Charts, RangeFilter, ErrorBoundary
    layout/                Sidebar and top bar
    workouts/              Workout editor, forms, exercise picker and catalogue, analytics
    progress/              Photo upload and gallery
  pages/                   Dashboard, Workouts, Nutrition, Body, Habits, Profile/Settings, Auth
  hooks/                   useAuth, useData (shared data store), useToast, useAction, useRoute, useSignedUrls
  services/                All Supabase queries (fitness, workouts, photos) and error mapping
  utils/                   Pure business logic: workout stats and PRs, metrics, validation, formatting
  __tests__/               Unit tests for the business logic
supabase/
  schema.sql               Migration 001: base tables, RLS, private photo bucket
  migrations/
    002_complete_fittrack.sql   Exercises, sets, new columns, RLS, atomic save function
  verify.sql               Read-only checks for the setup
scripts/
  integration-test.mjs     Live end-to-end test against your Supabase project
vercel.json                SPA rewrites and caching/security headers
```

## Local installation

You need Node.js 20.19+ or 22.12+, npm, and a Supabase project.

```bash
git clone https://github.com/yasvanth3103/FitTrack.git
cd FitTrack
npm install
cp .env.example .env    # then fill in the two values below
```

## Environment setup

`.env` (git-ignored):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

Find both values in Supabase under **Project Settings → API Keys**. Use the **publishable** key (`sb_publishable_…`) or the legacy `anon` key.

> **Never** use a secret key (`sb_secret_…`) or the `service_role` key here. Every `VITE_*` value is built into the JavaScript that browsers download. If you use one by mistake, FitTrack shows a configuration error instead of loading.

## Supabase setup and database migrations

Run these in **Supabase Dashboard → SQL Editor**, in order. Paste each whole file and click **Run**:

1. `supabase/schema.sql`: base tables, RLS and the private `fittrack-progress` bucket. Skip this if you've already run it.
2. `supabase/migrations/002_complete_fittrack.sql`: the workout tracker, exercise catalogue, new columns and photo metadata.

Both scripts only add things and are safe to run more than once. They never drop tables or delete rows. Afterwards you can run `supabase/verify.sql`, which changes nothing, to check that RLS, policies, the bucket and the seeded exercises are in place.

**Authentication settings** (Dashboard → Authentication → URL Configuration):

- **Site URL:** your production URL, for example `https://fittrack.vercel.app`.
- **Redirect URLs:** add `http://localhost:5173` and your production URL. Email confirmation links return here.

## Local development

```bash
npm run dev               # start the app at http://localhost:5173
npm run typecheck         # TypeScript checks
npm test                  # unit tests (Vitest)
npm run build             # production build into dist/
npm run preview           # serve the production build locally
npm run test:integration  # live end-to-end test against your Supabase project (see below)
```

### Live integration test

`scripts/integration-test.mjs` signs in with real test accounts and runs every workflow against your project:

- **Workouts:** create, save sets, edit, complete, and check personal records.
- **Nutrition, measurements and habits:** add, edit, delete and check totals.
- **Photos:** upload, signed URL, privacy and delete.
- **Isolation:** checks that a second user can't reach the first user's data.

It uses only the publishable key, and it tags and deletes everything it creates.

1. Create two confirmed test accounts.
2. Create a file called `.env.test.local`. It is git-ignored.
   ```env
   FITTRACK_TEST_EMAIL=test1@example.com
   FITTRACK_TEST_PASSWORD=...
   FITTRACK_TEST_EMAIL_2=test2@example.com
   FITTRACK_TEST_PASSWORD_2=...
   ```
3. Run `npm run test:integration`.

## Production deployment (Vercel)

1. Push the repository to GitHub.
2. In Vercel, go to **Add New → Project** and import the repository. It detects Vite automatically: the build command is `npm run build` and the output folder is `dist`.
3. Under **Settings → Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key) for Production and Preview.
4. Deploy.
5. In Supabase, set the **Site URL** to the Vercel URL and add it to **Redirect URLs**.

`vercel.json` sends every route to `index.html`, so refreshes and deep links work (the app uses `#/page` URLs). It also sets long-term caching for hashed assets and basic security headers.

## Security notes

- RLS is enabled on every user-owned table, with select, insert, update and delete policies scoped to `auth.uid()`.
- Child rows (workout exercises and sets) are also checked against the parent's owner, so a user can't attach rows to someone else's workout.
- Workout saves go through `save_workout_exercises`. It's a `SECURITY INVOKER` function, so RLS still applies, and it runs in a single transaction, so a save either fully succeeds or changes nothing.
- Photos are stored under `{user_id}/…` in a private bucket. Storage policies restrict reading, uploading and deleting to the owner's folder.
