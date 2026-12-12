#!/usr/bin/env node
/**
 * FitTrack live integration test — runs against YOUR Supabase project using the
 * publishable key and real test accounts (never a secret key).
 *
 * Setup (once):
 *   1. Run supabase/migrations/002_complete_fittrack.sql in the SQL Editor.
 *   2. Create two confirmed test accounts in FitTrack (or Supabase → Auth → Add user).
 *   3. Create .env.test.local (git-ignored) with:
 *        FITTRACK_TEST_EMAIL=...
 *        FITTRACK_TEST_PASSWORD=...
 *        FITTRACK_TEST_EMAIL_2=...      # optional: enables cross-user RLS checks
 *        FITTRACK_TEST_PASSWORD_2=...
 *
 * Run:  npm run test:integration
 * Everything the script creates is tagged "[it-test]" and deleted at the end.
 */
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, "utf8").split("\n")
    .map(l => l.trim()).filter(l => l && !l.startsWith("#") && l.includes("="))
    .map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]));
}
const env = { ...loadEnv(".env"), ...loadEnv(".env.test.local"), ...process.env };
const URL_ = env.VITE_SUPABASE_URL, KEY = env.VITE_SUPABASE_ANON_KEY;
if (!URL_ || !KEY) { console.error("Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env"); process.exit(2); }
if (KEY.startsWith("sb_secret_")) { console.error("Refusing to run with a secret key. Use the publishable key."); process.exit(2); }
if (!env.FITTRACK_TEST_EMAIL || !env.FITTRACK_TEST_PASSWORD) { console.error("Missing FITTRACK_TEST_EMAIL / FITTRACK_TEST_PASSWORD (see header)."); process.exit(2); }

const TAG = "[it-test]";
const today = new Date().toISOString().slice(0, 10);
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const results = [];
let failures = 0;
async function check(name, fn) {
  try { await fn(); results.push(["PASS", name]); }
  catch (e) { failures++; results.push(["FAIL", `${name} — ${e.message}`]); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const ok = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const A = client();
const cleanup = [];

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function main() {
  let uid, workoutId, photo, foodId, measureDate, habitDate;

  // ---------------------------------------------------------- auth
  await check("Auth: sign in with email/password", async () => {
    const d = ok(await A.auth.signInWithPassword({ email: env.FITTRACK_TEST_EMAIL, password: env.FITTRACK_TEST_PASSWORD }), "sign in");
    uid = d.user.id; assert(d.session?.access_token, "no session");
  });
  if (!uid) return;
  await check("Auth: refresh session", async () => {
    const d = ok(await A.auth.refreshSession(), "refresh");
    assert(d.session?.user.id === uid, "refreshed session belongs to another user");
  });
  await check("Anonymous client cannot read workouts", async () => {
    const d = ok(await client().from("workout_sessions").select("id").limit(5), "anon select");
    assert(d.length === 0, `anon saw ${d.length} rows`);
  });

  // ---------------------------------------------------------- schema / profile
  await check("Migration 002 applied (new columns + tables reachable)", async () => {
    ok(await A.from("workout_sessions").select("id,name,status,completed_at").limit(1), "workout columns");
    ok(await A.from("workout_sets").select("id").limit(1), "workout_sets");
    ok(await A.from("profiles").select("water_target_ml,sleep_target_hours,step_target").limit(1), "profile targets");
  });
  let originalProfile;
  await check("Profile: read and update targets", async () => {
    originalProfile = ok(await A.from("profiles").select("*").eq("id", uid).maybeSingle(), "read profile");
    const p = ok(await A.from("profiles").upsert({ id: uid, water_target_ml: 3000, step_target: 9000 }).select().single(), "update profile");
    assert(p.water_target_ml === 3000 && p.step_target === 9000, "targets not saved");
  });

  // ---------------------------------------------------------- exercises
  let bench, incline, custom;
  await check("Exercises: 15 built-ins visible", async () => {
    const list = ok(await A.from("exercises").select("id,name,user_id"), "list exercises");
    bench = list.find(e => e.name === "Bench Press" && !e.user_id); incline = list.find(e => e.name === "Incline Dumbbell Press" && !e.user_id);
    assert(list.filter(e => !e.user_id).length >= 15 && bench && incline, "built-in exercises missing");
  });
  await check("Exercises: create custom exercise", async () => {
    custom = ok(await A.from("exercises").insert({ name: `${TAG} Cable Fly`, muscle_group: "Chest", equipment: "Cable", category: "Isolation" }).select().single(), "create custom");
    cleanup.push(() => A.from("exercises").delete().eq("id", custom.id));
    assert(custom.user_id === uid, "custom exercise not owned by user");
  });
  await check("Exercises: built-ins cannot be edited", async () => {
    const d = ok(await A.from("exercises").update({ description: "hacked" }).eq("id", bench.id).select(), "update builtin");
    assert(d.length === 0, "built-in exercise was modified");
  });

  // ---------------------------------------------------------- workouts
  await check("Workout: create (in progress)", async () => {
    const w = ok(await A.from("workout_sessions").insert({ name: `${TAG} Chest Day`, workout_type: "Push", performed_on: today, status: "in_progress" }).select().single(), "create workout");
    workoutId = w.id; cleanup.push(() => A.from("workout_sessions").delete().eq("id", workoutId));
    assert(w.status === "in_progress", "status not in_progress");
  });
  const exercisesPayload = () => [
    { exercise_id: bench.id, sets: [{ weight_kg: 40, reps: 12, completed: true }, { weight_kg: 50, reps: 10, completed: true }, { weight_kg: 60, reps: 8, completed: true }] },
    { exercise_id: incline.id, sets: [{ weight_kg: 15, reps: 12, completed: true }, { weight_kg: 17.5, reps: 10, completed: true }, { weight_kg: 20, reps: 8, completed: false }] },
    { exercise_id: custom.id, sets: [{ weight_kg: 10, reps: 15, completed: true }] },
  ];
  const readWorkout = async () => ok(await A.from("workout_sessions")
    .select("id,status,duration_minutes,workout_exercises(exercise_id,sort_order,workout_sets(set_number,weight_kg,reps,completed))").eq("id", workoutId).single(), "read workout");
  await check("Workout: add multiple exercises and sets (atomic RPC)", async () => {
    ok(await A.rpc("save_workout_exercises", { p_workout_id: workoutId, p_exercises: exercisesPayload() }), "rpc save");
    const w = await readWorkout();
    assert(w.workout_exercises.length === 3, `expected 3 exercises, got ${w.workout_exercises.length}`);
    const sets = w.workout_exercises.flatMap(e => e.workout_sets);
    assert(sets.length === 7, `expected 7 sets, got ${sets.length}`);
    const benchSets = w.workout_exercises.find(e => e.exercise_id === bench.id).workout_sets.sort((a, b) => a.set_number - b.set_number);
    assert(benchSets.map(s => `${s.weight_kg}x${s.reps}`).join() === "40x12,50x10,60x8", "bench sets mismatch");
  });
  await check("Workout: edit a set and delete a set", async () => {
    const p = exercisesPayload();
    p[0].sets[2] = { weight_kg: 62.5, reps: 6, completed: true }; // edit
    p[1].sets.pop();                                            // delete
    ok(await A.rpc("save_workout_exercises", { p_workout_id: workoutId, p_exercises: p }), "rpc resave");
    const w = await readWorkout();
    const sets = w.workout_exercises.flatMap(e => e.workout_sets);
    assert(sets.length === 6, `expected 6 sets after delete, got ${sets.length}`);
    assert(sets.some(s => Number(s.weight_kg) === 62.5 && s.reps === 6), "edited set not saved");
  });
  await check("Workout: invalid save is rejected and rolls back", async () => {
    const bad = [{ exercise_id: bench.id, sets: [{ weight_kg: 50, reps: 5, completed: true }] }, { exercise_id: bench.id, sets: [{ weight_kg: 5000, reps: 5, completed: true }] }];
    const { error } = await A.rpc("save_workout_exercises", { p_workout_id: workoutId, p_exercises: bad });
    assert(error, "invalid weight accepted");
    const w = await readWorkout();
    assert(w.workout_exercises.length === 3, "partial save was not rolled back");
  });
  await check("Workout: complete and verify history + personal record", async () => {
    ok(await A.from("workout_sessions").update({ status: "completed", completed_at: new Date().toISOString(), duration_minutes: 55 }).eq("id", workoutId), "complete");
    const hist = ok(await A.from("workout_sessions").select("id,status,duration_minutes").eq("status", "completed").order("performed_on", { ascending: false }), "history");
    const w = hist.find(x => x.id === workoutId);
    assert(w && w.duration_minutes === 55, "completed workout missing from history");
    const all = ok(await A.from("workout_sets").select("weight_kg,reps,completed,workout_exercises!inner(exercise_id,workout_session_id)").eq("workout_exercises.workout_session_id", workoutId), "sets");
    const maxBench = Math.max(...all.filter(s => s.completed && s.reps > 0 && s.workout_exercises.exercise_id === bench.id).map(s => Number(s.weight_kg)));
    assert(maxBench === 62.5, `expected bench PR 62.5, got ${maxBench}`);
  });
  await check("Exercises: custom exercise used in a workout cannot be deleted", async () => {
    const { error } = await A.from("exercises").delete().eq("id", custom.id);
    assert(error && error.code === "23503", "used exercise was deletable");
  });

  // ---------------------------------------------------------- nutrition
  await check("Nutrition: add, edit and verify daily totals", async () => {
    const f1 = ok(await A.from("food_entries").insert({ eaten_on: today, eaten_at: "08:15", meal_type: "Breakfast", food_name: `${TAG} Oats`, quantity: 1, quantity_unit: "bowl", calories: 350, protein_g: 12, carbs_g: 60, fat_g: 6 }).select().single(), "add food");
    const f2 = ok(await A.from("food_entries").insert({ eaten_on: today, meal_type: "Lunch", food_name: `${TAG} Chicken rice`, quantity: 250, quantity_unit: "g", calories: 500, protein_g: 40, carbs_g: 55, fat_g: 10 }).select().single(), "add food 2");
    foodId = f1.id;
    cleanup.push(() => A.from("food_entries").delete().like("food_name", `${TAG}%`));
    ok(await A.from("food_entries").update({ calories: 400, protein_g: 15 }).eq("id", f1.id), "edit food");
    const rows = ok(await A.from("food_entries").select("calories,protein_g").eq("eaten_on", today).like("food_name", `${TAG}%`), "read foods");
    const cal = rows.reduce((s, r) => s + Number(r.calories), 0), pro = rows.reduce((s, r) => s + Number(r.protein_g), 0);
    assert(cal === 900 && pro === 55, `totals wrong: ${cal} kcal, ${pro} g protein`);
    assert(f2.id, "second entry missing");
  });
  await check("Nutrition: delete meal", async () => {
    ok(await A.from("food_entries").delete().eq("id", foodId), "delete food");
    const rows = ok(await A.from("food_entries").select("id").eq("id", foodId), "read deleted");
    assert(rows.length === 0, "food entry still exists");
  });

  // ---------------------------------------------------------- body
  measureDate = day(400); // far in the past to avoid clashing with real entries
  await check("Body: add measurements, then update by date (no duplicates)", async () => {
    const existing = ok(await A.from("body_measurements").select("id").eq("measured_on", measureDate), "pre-check");
    assert(existing.length === 0, "test date already has a real measurement; aborting body test to protect your data");
    cleanup.push(() => A.from("body_measurements").delete().eq("measured_on", measureDate).like("notes", `${TAG}%`));
    ok(await A.from("body_measurements").upsert({ measured_on: measureDate, weight_kg: 82.4, height_cm: 180, waist_cm: 88, neck_cm: 38, body_fat_pct: 18.5, notes: TAG }, { onConflict: "user_id,measured_on" }), "add measurement");
    ok(await A.from("body_measurements").upsert({ measured_on: measureDate, weight_kg: 82.0, height_cm: 180, waist_cm: 87.5, notes: TAG }, { onConflict: "user_id,measured_on" }), "update measurement");
    const rows = ok(await A.from("body_measurements").select("weight_kg,waist_cm").eq("measured_on", measureDate), "read");
    assert(rows.length === 1 && Number(rows[0].weight_kg) === 82 && Number(rows[0].waist_cm) === 87.5, "measurement not updated in place");
  });
  await check("Body: out-of-range values rejected", async () => {
    const { error } = await A.from("body_measurements").upsert({ measured_on: measureDate, body_fat_pct: 90, notes: TAG }, { onConflict: "user_id,measured_on" });
    assert(error, "body fat 90% accepted");
  });

  // ---------------------------------------------------------- habits
  habitDate = day(401);
  await check("Habits: update water, sleep and steps; one row per day", async () => {
    const existing = ok(await A.from("daily_habits").select("id").eq("tracked_on", habitDate), "pre-check");
    assert(existing.length === 0, "test date already has a real habit entry; aborting to protect your data");
    cleanup.push(() => A.from("daily_habits").delete().eq("tracked_on", habitDate).like("notes", `${TAG}%`));
    ok(await A.from("daily_habits").upsert({ tracked_on: habitDate, water_ml: 500, notes: TAG }, { onConflict: "user_id,tracked_on" }), "water");
    ok(await A.from("daily_habits").upsert({ tracked_on: habitDate, water_ml: 1000, sleep_hours: 7.5, notes: TAG }, { onConflict: "user_id,tracked_on" }), "sleep");
    ok(await A.from("daily_habits").upsert({ tracked_on: habitDate, water_ml: 1000, sleep_hours: 7.5, steps: 8421, notes: TAG }, { onConflict: "user_id,tracked_on" }), "steps");
    const rows = ok(await A.from("daily_habits").select("water_ml,sleep_hours,steps").eq("tracked_on", habitDate), "history");
    assert(rows.length === 1, `expected 1 row, got ${rows.length}`);
    assert(rows[0].water_ml === 1000 && Number(rows[0].sleep_hours) === 7.5 && rows[0].steps === 8421, "habit values wrong");
  });

  // ---------------------------------------------------------- photos
  const path = `${uid}/it-test-${Date.now()}.png`;
  await check("Photos: upload to private bucket and save metadata", async () => {
    ok(await A.storage.from("fittrack-progress").upload(path, PNG, { contentType: "image/png", upsert: false }), "upload");
    cleanup.push(() => A.storage.from("fittrack-progress").remove([path]));
    photo = ok(await A.from("progress_photos").insert({ storage_path: path, taken_on: today, caption: TAG, content_type: "image/png", size_bytes: PNG.length }).select().single(), "metadata");
    cleanup.push(() => A.from("progress_photos").delete().eq("id", photo.id));
  });
  await check("Photos: bucket is private (public URL does not serve the file)", async () => {
    const { data } = A.storage.from("fittrack-progress").getPublicUrl(path);
    const res = await fetch(data.publicUrl);
    assert(res.status >= 400, `public URL returned ${res.status}`);
  });
  await check("Photos: signed URL displays the image; persists on re-read", async () => {
    const d = ok(await A.storage.from("fittrack-progress").createSignedUrl(path, 60), "signed url");
    const res = await fetch(d.signedUrl);
    assert(res.ok, `signed URL returned ${res.status}`);
    const rows = ok(await A.from("progress_photos").select("id").eq("id", photo.id), "re-read");
    assert(rows.length === 1, "photo metadata missing");
  });
  await check("Photos: wrong file type rejected by bucket", async () => {
    const { error } = await A.storage.from("fittrack-progress").upload(`${uid}/it-test-${Date.now()}.gif`, Buffer.from("GIF89a"), { contentType: "image/gif" });
    assert(error, "GIF upload accepted");
  });
  await check("Photos: cannot upload into another user's folder", async () => {
    const { error } = await A.storage.from("fittrack-progress").upload(`00000000-0000-0000-0000-000000000000/evil.png`, PNG, { contentType: "image/png" });
    assert(error, "upload into foreign folder accepted");
  });

  // ---------------------------------------------------------- cross-user
  if (env.FITTRACK_TEST_EMAIL_2 && env.FITTRACK_TEST_PASSWORD_2) {
    const B = client();
    await check("Cross-user: second account signs in", async () => { ok(await B.auth.signInWithPassword({ email: env.FITTRACK_TEST_EMAIL_2, password: env.FITTRACK_TEST_PASSWORD_2 }), "sign in B"); });
    await check("Cross-user: B cannot read A's workout, custom exercise or photo rows", async () => {
      const w = ok(await B.from("workout_sessions").select("id").eq("id", workoutId), "w");
      const p = ok(await B.from("progress_photos").select("id").eq("id", photo.id), "p");
      const c = ok(await B.from("exercises").select("id").eq("id", custom.id), "c");
      assert(w.length === 0 && p.length === 0 && c.length === 0, "B can see A's rows");
    });
    await check("Cross-user: B cannot modify A's workout", async () => {
      const { error } = await B.rpc("save_workout_exercises", { p_workout_id: workoutId, p_exercises: [] });
      assert(error, "B saved into A's workout");
      const d = ok(await B.from("workout_sessions").delete().eq("id", workoutId).select(), "delete");
      assert(d.length === 0, "B deleted A's workout");
    });
    await check("Cross-user: B cannot view or delete A's photo file", async () => {
      const { data, error } = await B.storage.from("fittrack-progress").createSignedUrl(path, 60);
      assert(error || !data?.signedUrl, "B obtained a signed URL for A's photo");
      await B.storage.from("fittrack-progress").remove([path]);
      const d = ok(await A.storage.from("fittrack-progress").createSignedUrl(path, 60), "A still has file");
      assert(d.signedUrl, "A's file was deleted by B");
    });
    await B.auth.signOut();
  } else {
    results.push(["SKIP", "Cross-user checks (set FITTRACK_TEST_EMAIL_2 / FITTRACK_TEST_PASSWORD_2 to enable)"]);
  }

  // ---------------------------------------------------------- photo delete (last, uses A)
  await check("Photos: delete file and metadata", async () => {
    ok(await A.storage.from("fittrack-progress").remove([path]), "remove file");
    ok(await A.from("progress_photos").delete().eq("id", photo.id), "remove row");
    const rows = ok(await A.from("progress_photos").select("id").eq("id", photo.id), "re-read");
    const list = ok(await A.storage.from("fittrack-progress").list(uid, { search: path.split("/")[1] }), "list");
    assert(rows.length === 0 && list.length === 0, "photo not fully deleted");
  });

  // restore profile
  if (originalProfile) cleanup.push(() => A.from("profiles").update({ water_target_ml: originalProfile.water_target_ml, step_target: originalProfile.step_target }).eq("id", uid));
}

try {
  await main();
} finally {
  for (const fn of cleanup.reverse()) { try { await fn(); } catch { /* best effort */ } }
  await A.auth.signOut().catch(() => {});
  for (const [status, name] of results) console.log(`${status.padEnd(4)}  ${name}`);
  console.log(`\n${results.filter(r => r[0] === "PASS").length} passed, ${failures} failed, ${results.filter(r => r[0] === "SKIP").length} skipped`);
  process.exitCode = failures ? 1 : 0;
}
