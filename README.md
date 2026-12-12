# FitTrack

A personal fitness tracking web app built with React, TypeScript, Vite, Supabase and Recharts.

## Included in this MVP

- Supabase email/password authentication
- Personal profile and daily calorie/macronutrient goals
- Workout session logging and history
- Food diary with calories, protein, carbohydrates and fat
- Dated body weight and body measurements
- Daily water, sleep and steps tracking
- Dashboard with live summaries and weight trend chart
- PostgreSQL Row Level Security policies
- Private Supabase Storage bucket and access policies for progress photos (photo upload UI is a follow-up, not currently wired in this MVP)

## 1. Requirements

- Node.js 20.19+ or 22.12+
- npm
- A Supabase account

Check your versions:

```bash
node -v
npm -v
```

## 2. Create Supabase project

1. Open https://supabase.com/dashboard and create a project.
2. Save the database password securely.
3. Open **SQL Editor**.
4. Open `supabase/schema.sql` from this project, paste the entire file and run it.
5. Go to **Project Settings → API** and copy:
   - Project URL
   - anon / publishable key

Do not use the `service_role` key in the browser.

## 3. Configure environment

From the project folder:

```bash
cp .env.example .env
```

Fill `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Restart Vite after changing environment variables.

## 4. Install and run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually http://localhost:5173.

## 5. Create your account

1. Choose **Create an account**.
2. Register with your email and a strong password.
3. If email confirmation is enabled, confirm the email before signing in.
4. Open **Profile & goals** and set your name, target weight and nutrition targets.
5. Start logging workouts, meals, measurements and habits.

For a personal project, keep email confirmation enabled. If you temporarily disable it for local testing, turn it back on before production.

## 6. Test before deployment

```bash
npm run typecheck
npm run build
npm run preview
```

Manual acceptance checklist:

- [ ] New user can sign up and sign in.
- [ ] User can sign out and sign back in.
- [ ] Profile name and nutrition goals persist after refresh.
- [ ] Workout session can be created and appears in history.
- [ ] Food entry saves and updates daily calorie/macronutrient totals.
- [ ] Food from a different date does not count toward today's totals.
- [ ] Body measurement can be saved for a date.
- [ ] Saving another measurement on the same date updates that date's entry rather than creating a duplicate.
- [ ] Weight chart uses saved dated measurements.
- [ ] Habit record can be saved and edited for a date.
- [ ] Mobile navigation works at narrow widths.
- [ ] A second test account cannot read the first account's rows (verify with two accounts).

### RLS isolation test

Create two test accounts. Add one food entry under account A. Sign out and sign in as account B. Account B should see no rows from account A. Also verify in Supabase SQL Editor using the authenticated API/session rather than the service-role key; service-role access bypasses RLS.

## 7. Deploy to Vercel

1. Push this project to a private GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Add environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Deploy.
8. In Supabase → Authentication → URL Configuration:
   - Set Site URL to your deployed Vercel URL.
   - Add the Vercel URL to Redirect URLs.
9. Test sign-in, sign-out and a fresh data entry on the deployed website.

## Data model

| Table | Purpose |
|---|---|
| profiles | User profile and daily targets |
| workout_sessions | Dated workout sessions |
| food_entries | Dated meal and nutrition entries |
| body_measurements | Weight and body measurements |
| daily_habits | Water, sleep and step totals |
| progress_photos | Private image metadata and storage path |

All user tables have Row Level Security enabled. User-owned rows are scoped to `auth.uid()`.

## Scope boundaries

This release intentionally does not include:
- Food database / barcode scanning / automatic nutrition lookup
- Exercise catalogue, set-by-set workout logging or personal records
- Wearable integrations
- AI coaching or diet generation
- Social features
- Progress-photo upload/gallery UI (private bucket and metadata table are prepared)

These are not blockers for the stated MVP. Avoid adding them before the core application is deployed and tested.

## Troubleshooting

- **“Missing Supabase environment variables”**: check `.env` is in the project root and restart `npm run dev`.
- **Invalid API key**: use the project anon/publishable key, not the service-role key.
- **Email confirmation**: check your inbox and Supabase Auth settings.
- **Table not found**: run `supabase/schema.sql` in the correct Supabase project.
- **Permission denied / RLS**: confirm you are signed in and the SQL policies ran successfully.
- **Vercel deployed but auth fails**: check the production environment variables and Supabase redirect URL allowlist.
