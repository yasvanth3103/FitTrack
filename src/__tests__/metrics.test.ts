import { describe, expect, it } from "vitest";
import type { BodyMeasurement, DailyHabit, FoodEntry } from "../types";
import {
  averageSleep, bmi, bmiCategory, bucketer, caloriesByDay, compareMeasurements, habitCompletion,
  latestValue, macroDistribution, nutritionTotals, presetRange, rangeDays,
} from "../utils/metrics";

const food = (eaten_on: string, calories: number, p = 0, c = 0, f = 0): FoodEntry => ({
  id: Math.random().toString(), eaten_on, eaten_at: null, meal_type: "Lunch", food_name: "x", quantity: 1,
  quantity_unit: "serving", calories, protein_g: p, carbs_g: c, fat_g: f, created_at: "",
});
const m = (measured_on: string, v: Partial<BodyMeasurement>): BodyMeasurement => ({
  id: measured_on, measured_on, weight_kg: null, height_cm: null, chest_cm: null, waist_cm: null, hips_cm: null,
  arm_cm: null, thigh_cm: null, neck_cm: null, body_fat_pct: null, notes: null, ...v,
});

describe("dates", () => {
  it("preset ranges are inclusive", () => {
    expect(presetRange("7d", new Date("2026-12-12T09:00:00"))).toEqual({ from: "2026-12-06", to: "2026-12-12" });
    expect(rangeDays({ from: "2026-12-06", to: "2026-12-12" })).toHaveLength(7);
    expect(rangeDays({ from: "2026-12-12", to: "2026-12-01" })).toEqual([]);
  });
  it("buckets by day up to 31 days, by week beyond", () => {
    expect(bucketer({ from: "2026-12-01", to: "2026-12-12" }).daily).toBe(true);
    const b = bucketer({ from: "2026-09-14", to: "2026-12-12" });
    expect(b.daily).toBe(false);
    expect(b.key("2026-12-10")).toBe("2026-12-07");
  });
});

describe("nutrition", () => {
  const entries = [food("2026-12-12", 500, 30, 50, 10), food("2026-12-12", 300.5, 20, 10, 5), food("2026-12-11", 1000)];
  it("totals sum saved entries", () => {
    expect(nutritionTotals(entries.slice(0, 2))).toEqual({ calories: 800.5, protein: 50, carbs: 60, fat: 15 });
  });
  it("macro distribution uses 4/4/9 kcal", () => {
    const d = macroDistribution({ calories: 0, protein: 50, carbs: 50, fat: 0 });
    expect(d.map(x => x.pct)).toEqual([50, 50, 0]);
    expect(macroDistribution({ calories: 100, protein: 0, carbs: 0, fat: 0 })).toEqual([]);
  });
  it("calories by day fills empty days with zero", () => {
    const rows = caloriesByDay(entries, ["2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(rows.map(r => r.calories)).toEqual([0, 1000, 800.5]);
    expect(rows.map(r => r.logged)).toEqual([false, true, true]);
  });
});

describe("body", () => {
  it("BMI only with valid height and weight", () => {
    expect(bmi(80, 180)).toBe(24.7);
    expect(bmi(80, null)).toBeNull();
    expect(bmi(null, 180)).toBeNull();
    expect(bmi(80, 20)).toBeNull();
    expect(bmiCategory(24.7)).toBe("Healthy range");
  });
  it("compares the two most recent recorded values per metric", () => {
    const list = [m("2026-12-01", { weight_kg: 82, waist_cm: 90, height_cm: 180 }), m("2026-12-08", { weight_kg: 81.2 }), m("2026-12-05", { waist_cm: 88.5 })];
    const c = Object.fromEntries(compareMeasurements(list).map(x => [x.key, x]));
    expect(c.weight_kg).toMatchObject({ current: 81.2, previous: 82, change: -0.8 });
    expect(c.waist_cm).toMatchObject({ current: 88.5, previous: 90, change: -1.5 });
    expect(c.height_cm).toMatchObject({ current: 180, previous: null, change: null });
    expect(c.chest_cm.current).toBeNull();
    expect(latestValue(list, "height_cm")).toBe(180);
  });
});

describe("habits", () => {
  const t = { water_target_ml: 2000, sleep_target_hours: 8, step_target: 10000 };
  const h = (v: Partial<DailyHabit>): DailyHabit => ({ id: "1", tracked_on: "2026-12-12", water_ml: 0, sleep_hours: null, steps: null, notes: null, ...v });
  it("completion caps each habit at 100% and averages", () => {
    expect(habitCompletion(h({ water_ml: 3000, sleep_hours: 4, steps: 5000 }), t).overall).toBe(67);
    expect(habitCompletion(null, t).overall).toBe(0);
  });
  it("average sleep ignores missing values", () => {
    expect(averageSleep([h({ sleep_hours: 7 }), h({ sleep_hours: 8 }), h({})])).toBe(7.5);
    expect(averageSleep([])).toBeNull();
  });
});
