import { differenceInCalendarDays, eachDayOfInterval, format, startOfWeek, subDays } from "date-fns";
import type { BodyMeasurement, DailyHabit, DateRange, FoodEntry, Profile } from "../types";
import { fromIso, isoDate } from "./format";

// ---------------------------------------------------------------- dates
export type RangePreset = "7d" | "30d" | "90d" | "custom";

export function presetRange(preset: Exclude<RangePreset, "custom">, now = new Date()): DateRange {
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  return { from: isoDate(subDays(now, days - 1)), to: isoDate(now) };
}

export function inRange(day: string, r: DateRange): boolean {
  return day >= r.from && day <= r.to;
}

export function rangeDays(r: DateRange): string[] {
  if (r.from > r.to) return [];
  return eachDayOfInterval({ start: fromIso(r.from), end: fromIso(r.to) }).map(d => isoDate(d));
}

/** Bucket key for charts: per day for short ranges, per week (Mon) for longer ones. */
export function bucketer(r: DateRange): { daily: boolean; key: (day: string) => string; label: (key: string) => string; keys: string[] } {
  const span = differenceInCalendarDays(fromIso(r.to), fromIso(r.from)) + 1;
  if (span <= 31) {
    return { daily: true, key: d => d, label: k => format(fromIso(k), span <= 7 ? "EEE" : "dd MMM"), keys: rangeDays(r) };
  }
  const weekKey = (d: string) => isoDate(startOfWeek(fromIso(d), { weekStartsOn: 1 }));
  const keys = [...new Set(rangeDays(r).map(weekKey))];
  return { daily: false, key: weekKey, label: k => `Wk ${format(fromIso(k), "dd MMM")}`, keys };
}

// ---------------------------------------------------------------- nutrition
export type MacroTotals = { calories: number; protein: number; carbs: number; fat: number };

export function nutritionTotals(entries: FoodEntry[]): MacroTotals {
  return entries.reduce<MacroTotals>((t, e) => ({
    calories: t.calories + Number(e.calories || 0),
    protein: t.protein + Number(e.protein_g || 0),
    carbs: t.carbs + Number(e.carbs_g || 0),
    fat: t.fat + Number(e.fat_g || 0),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

/** Share of calories from each macro (4/4/9 kcal per gram). Empty when no macros logged. */
export function macroDistribution(t: MacroTotals) {
  const parts = [
    { name: "Protein", kcal: t.protein * 4, grams: t.protein },
    { name: "Carbs", kcal: t.carbs * 4, grams: t.carbs },
    { name: "Fat", kcal: t.fat * 9, grams: t.fat },
  ];
  const total = parts.reduce((s, p) => s + p.kcal, 0);
  if (total <= 0) return [];
  return parts.map(p => ({ ...p, pct: Math.round((p.kcal / total) * 1000) / 10 }));
}

export function caloriesByDay(entries: FoodEntry[], days: string[]) {
  const byDay = new Map<string, FoodEntry[]>();
  for (const e of entries) byDay.set(e.eaten_on, [...(byDay.get(e.eaten_on) ?? []), e]);
  return days.map(d => ({ day: d, label: format(fromIso(d), "EEE dd"), logged: byDay.has(d), ...nutritionTotals(byDay.get(d) ?? []) }));
}

// ---------------------------------------------------------------- body
export function bmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
  if (!weightKg || !heightCm || weightKg < 20 || weightKg > 500 || heightCm < 50 || heightCm > 272) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export function bmiCategory(value: number): string {
  if (value < 18.5) return "Underweight";
  if (value < 25) return "Healthy range";
  if (value < 30) return "Overweight";
  return "Obese range";
}

/** Measurements sorted oldest → newest. */
export function sortMeasurements(list: BodyMeasurement[]): BodyMeasurement[] {
  return [...list].sort((a, b) => a.measured_on.localeCompare(b.measured_on));
}

export function latestValue<K extends keyof BodyMeasurement>(list: BodyMeasurement[], key: K): BodyMeasurement[K] | null {
  const sorted = sortMeasurements(list);
  for (let i = sorted.length - 1; i >= 0; i--) if (sorted[i][key] != null) return sorted[i][key];
  return null;
}

export const MEASUREMENT_FIELDS = [
  { key: "weight_kg", label: "Weight", unit: "kg" },
  { key: "body_fat_pct", label: "Body fat", unit: "%" },
  { key: "chest_cm", label: "Chest", unit: "cm" },
  { key: "waist_cm", label: "Waist", unit: "cm" },
  { key: "hips_cm", label: "Hips", unit: "cm" },
  { key: "arm_cm", label: "Arm", unit: "cm" },
  { key: "thigh_cm", label: "Thigh", unit: "cm" },
  { key: "neck_cm", label: "Neck", unit: "cm" },
  { key: "height_cm", label: "Height", unit: "cm" },
] as const;
export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]["key"];

/** For each metric: the two most recent recorded values and the change between them. */
export function compareMeasurements(list: BodyMeasurement[]) {
  const sorted = sortMeasurements(list);
  return MEASUREMENT_FIELDS.map(f => {
    const recorded = sorted.filter(m => m[f.key] != null);
    const current = recorded.at(-1);
    const previous = recorded.at(-2);
    const cur = current ? Number(current[f.key]) : null;
    const prev = previous ? Number(previous[f.key]) : null;
    return {
      ...f, current: cur, currentDate: current?.measured_on ?? null, previous: prev,
      previousDate: previous?.measured_on ?? null,
      change: cur !== null && prev !== null ? Math.round((cur - prev) * 10) / 10 : null,
    };
  });
}

// ---------------------------------------------------------------- habits
export type HabitTargets = Pick<Profile, "water_target_ml" | "sleep_target_hours" | "step_target">;
export const DEFAULT_HABIT_TARGETS: HabitTargets = { water_target_ml: 2500, sleep_target_hours: 8, step_target: 10000 };

/** Average of water/sleep/steps progress, each capped at 100%. Missing values count as 0. */
export function habitCompletion(h: DailyHabit | undefined | null, t: HabitTargets) {
  const part = (v: number | null | undefined, target: number) => (target > 0 && v ? Math.min(1, v / target) : 0);
  const water = part(h?.water_ml, t.water_target_ml);
  const sleep = part(h?.sleep_hours, t.sleep_target_hours);
  const steps = part(h?.steps, t.step_target);
  return { water, sleep, steps, overall: Math.round(((water + sleep + steps) / 3) * 100) };
}

export function averageSleep(habits: DailyHabit[]): number | null {
  const v = habits.map(h => h.sleep_hours).filter((x): x is number => x != null && x > 0);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}
