import { describe, expect, it } from "vitest";
import type { Exercise, WorkoutSession, WorkoutSet } from "../types";
import {
  estimateOneRepMax, exerciseHistory, isValidSet, monthlyTrend, muscleDistribution,
  personalRecords, averageDuration, weeklyTrend, workoutVolume,
} from "../utils/workoutStats";

const set = (weight_kg: number, reps: number, completed = true, set_number = 1): WorkoutSet => ({ weight_kg, reps, completed, set_number });
let n = 0;
const workout = (performed_on: string, exercises: { id: string; sets: WorkoutSet[] }[], extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: `w${++n}`, performed_on, workout_type: "Push", name: null, duration_minutes: null, notes: null, status: "completed",
  completed_at: null, created_at: `${performed_on}T10:00:00Z`,
  exercises: exercises.map((e, i) => ({ id: `we${n}-${i}`, exercise_id: e.id, sort_order: i, notes: null, sets: e.sets })),
  ...extra,
});

describe("set validity and volume", () => {
  it("only completed sets with reps count", () => {
    expect(isValidSet(set(60, 8))).toBe(true);
    expect(isValidSet(set(60, 8, false))).toBe(false);
    expect(isValidSet(set(60, 0))).toBe(false);
    expect(isValidSet(set(0, 20))).toBe(true); // bodyweight
    expect(isValidSet(set(Number.NaN, 5))).toBe(false);
  });
  it("volume = weight × reps over valid sets (spec example)", () => {
    const w = workout("2026-12-01", [
      { id: "bench", sets: [set(40, 12), set(50, 10), set(60, 8)] },
      { id: "incline", sets: [set(15, 12), set(17.5, 10), set(20, 8), set(100, 10, false)] },
    ]);
    expect(workoutVolume(w)).toBe(40 * 12 + 50 * 10 + 60 * 8 + 15 * 12 + 17.5 * 10 + 20 * 8);
  });
});

describe("estimateOneRepMax", () => {
  it("uses Epley for 2–12 reps and returns weight for 1 rep", () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(60, 8)).toBe(76);
    expect(estimateOneRepMax(100, 13)).toBeNull();
    expect(estimateOneRepMax(0, 10)).toBeNull();
  });
});

describe("personalRecords", () => {
  const ws = [
    workout("2026-11-01", [{ id: "bench", sets: [set(50, 10), set(55, 8)] }]),
    workout("2026-11-08", [{ id: "bench", sets: [set(60, 6), set(62.5, 5), set(200, 1, false)] }]),
    workout("2026-11-15", [{ id: "bench", sets: [set(40, 20)] }]),
  ];
  const r = personalRecords(ws).get("bench")!;
  it("tracks max weight, ignoring incomplete sets", () => {
    expect(r.maxWeight?.value).toBe(62.5);
    expect(r.maxWeight?.date).toBe("2026-11-08");
  });
  it("keeps the previous best from an earlier workout", () => {
    expect(r.previousMaxWeight?.value).toBe(55);
    expect(r.previousMaxWeight?.date).toBe("2026-11-01");
  });
  it("tracks max reps and best estimated 1RM", () => {
    expect(r.maxReps?.value).toBe(20);
    expect(r.bestOneRepMax?.value).toBe(estimateOneRepMax(62.5, 5));
  });
  it("records last performance and session count", () => {
    expect(r.lastPerformance).toMatchObject({ date: "2026-11-15", topWeight: 40, topReps: 20 });
    expect(r.sessions).toBe(3);
  });
  it("ignores exercises with no valid sets", () => {
    expect(personalRecords([workout("2026-11-01", [{ id: "squat", sets: [set(100, 5, false)] }])]).has("squat")).toBe(false);
  });
});

describe("analytics", () => {
  const exercises = [{ id: "bench", muscle_group: "Chest" }, { id: "row", muscle_group: "Back" }] as Exercise[];
  const ws = [
    workout("2026-12-06", [{ id: "bench", sets: [set(50, 10), set(50, 10)] }, { id: "row", sets: [set(40, 10)] }], { duration_minutes: 60 }),
    workout("2026-12-10", [{ id: "bench", sets: [set(55, 8)] }], { duration_minutes: 40 }),
  ];
  it("muscle distribution counts valid sets", () => {
    expect(muscleDistribution(ws, exercises)).toEqual([{ group: "Chest", sets: 3 }, { group: "Back", sets: 1 }]);
  });
  it("weekly trend buckets by Monday weeks", () => {
    const weeks = weeklyTrend(ws, 2, new Date("2026-12-12T12:00:00"));
    expect(weeks.map(w => w.workouts)).toEqual([1, 1]);
    expect(weeks[1].volume).toBe(440);
  });
  it("monthly trend", () => {
    expect(monthlyTrend(ws, 2, new Date("2026-12-12T12:00:00")).map(m => m.workouts)).toEqual([0, 2]);
  });
  it("average duration and exercise history", () => {
    expect(averageDuration(ws)).toBe(50);
    expect(exerciseHistory(ws, "bench").map(h => h.topWeight)).toEqual([50, 55]);
  });
});
