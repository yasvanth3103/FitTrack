/**
 * Database operations for profiles, nutrition, body measurements and habits.
 * Row ownership is enforced by RLS; user_id defaults to auth.uid() in the DB.
 */
import type { BodyMeasurement, DailyHabit, FoodEntry, Profile } from "../types";
import { toNullableNumber, toNumber } from "../utils/format";
import { db, unwrap } from "./client";

const LIMIT = 2000;

// ------------------------------------------------------------- profile
const PROFILE_DEFAULTS = {
  full_name: null, goal_weight_kg: null, daily_calorie_target: 2200, daily_protein_target_g: 140,
  daily_carbs_target_g: 220, daily_fat_target_g: 70, water_target_ml: 2500, sleep_target_hours: 8, step_target: 10000,
};

function toProfile(row: Record<string, unknown> | null, id: string): Profile {
  const r = { ...PROFILE_DEFAULTS, ...(row ?? {}) } as Record<string, unknown>;
  return {
    id, full_name: (r.full_name as string | null) || null,
    goal_weight_kg: toNullableNumber(r.goal_weight_kg),
    daily_calorie_target: toNumber(r.daily_calorie_target, 2200),
    daily_protein_target_g: toNumber(r.daily_protein_target_g, 140),
    daily_carbs_target_g: toNumber(r.daily_carbs_target_g, 220),
    daily_fat_target_g: toNumber(r.daily_fat_target_g, 70),
    water_target_ml: toNumber(r.water_target_ml, 2500),
    sleep_target_hours: toNumber(r.sleep_target_hours, 8),
    step_target: toNumber(r.step_target, 10000),
  };
}

export async function getProfile(userId: string): Promise<Profile> {
  const row = unwrap(await db().from("profiles").select("*").eq("id", userId).maybeSingle());
  return toProfile(row, userId);
}

export async function saveProfile(p: Profile): Promise<Profile> {
  const row = unwrap(await db().from("profiles").upsert(p).select().single());
  return toProfile(row, p.id);
}

// ------------------------------------------------------------- food
export type FoodInput = Omit<FoodEntry, "id" | "created_at">;

function toFood(r: Record<string, unknown>): FoodEntry {
  return {
    id: String(r.id), eaten_on: String(r.eaten_on), eaten_at: r.eaten_at ? String(r.eaten_at).slice(0, 5) : null,
    meal_type: r.meal_type as FoodEntry["meal_type"], food_name: String(r.food_name),
    quantity: toNumber(r.quantity, 1), quantity_unit: String(r.quantity_unit ?? "serving"),
    calories: toNumber(r.calories), protein_g: toNumber(r.protein_g), carbs_g: toNumber(r.carbs_g), fat_g: toNumber(r.fat_g),
    created_at: String(r.created_at ?? ""),
  };
}

export async function listFoods(): Promise<FoodEntry[]> {
  const rows = unwrap(await db().from("food_entries").select("*").order("eaten_on", { ascending: false }).order("eaten_at", { ascending: true, nullsFirst: false }).limit(LIMIT));
  return (rows ?? []).map(toFood);
}
export async function createFood(input: FoodInput): Promise<FoodEntry> {
  return toFood(unwrap(await db().from("food_entries").insert(input).select().single()));
}
export async function updateFood(id: string, input: FoodInput): Promise<FoodEntry> {
  return toFood(unwrap(await db().from("food_entries").update(input).eq("id", id).select().single()));
}
export async function deleteFood(id: string): Promise<void> {
  unwrap(await db().from("food_entries").delete().eq("id", id));
}

// ------------------------------------------------------------- body
export type MeasurementInput = Omit<BodyMeasurement, "id">;
const MEASURE_KEYS = ["weight_kg", "height_cm", "chest_cm", "waist_cm", "hips_cm", "arm_cm", "thigh_cm", "neck_cm", "body_fat_pct"] as const;

function toMeasurement(r: Record<string, unknown>): BodyMeasurement {
  const m = { id: String(r.id), measured_on: String(r.measured_on), notes: (r.notes as string | null) ?? null } as BodyMeasurement;
  for (const k of MEASURE_KEYS) m[k] = toNullableNumber(r[k]);
  return m;
}

export async function listMeasurements(): Promise<BodyMeasurement[]> {
  const rows = unwrap(await db().from("body_measurements").select("*").order("measured_on", { ascending: true }).limit(LIMIT));
  return (rows ?? []).map(toMeasurement);
}
/** New measurement. One entry per date: a second save for the same date updates it. */
export async function upsertMeasurement(input: MeasurementInput): Promise<BodyMeasurement> {
  return toMeasurement(unwrap(await db().from("body_measurements").upsert(input, { onConflict: "user_id,measured_on" }).select().single()));
}
export async function updateMeasurement(id: string, input: MeasurementInput): Promise<BodyMeasurement> {
  return toMeasurement(unwrap(await db().from("body_measurements").update(input).eq("id", id).select().single()));
}
export async function deleteMeasurement(id: string): Promise<void> {
  unwrap(await db().from("body_measurements").delete().eq("id", id));
}

// ------------------------------------------------------------- habits
export type HabitInput = Omit<DailyHabit, "id">;

function toHabit(r: Record<string, unknown>): DailyHabit {
  return {
    id: String(r.id), tracked_on: String(r.tracked_on), water_ml: toNumber(r.water_ml),
    sleep_hours: toNullableNumber(r.sleep_hours), steps: toNullableNumber(r.steps), notes: (r.notes as string | null) ?? null,
  };
}

export async function listHabits(): Promise<DailyHabit[]> {
  const rows = unwrap(await db().from("daily_habits").select("*").order("tracked_on", { ascending: false }).limit(LIMIT));
  return (rows ?? []).map(toHabit);
}
/** Insert-or-update by (user, date): the unique constraint prevents duplicate days. */
export async function upsertHabit(input: HabitInput): Promise<DailyHabit> {
  return toHabit(unwrap(await db().from("daily_habits").upsert(input, { onConflict: "user_id,tracked_on" }).select().single()));
}
export async function deleteHabit(id: string): Promise<void> {
  unwrap(await db().from("daily_habits").delete().eq("id", id));
}
