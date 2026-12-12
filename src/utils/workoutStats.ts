import { format, startOfMonth, startOfWeek, subMonths, subWeeks } from "date-fns";
import type { Exercise, WorkoutSession, WorkoutSet } from "../types";
import { fromIso, isoDate } from "./format";

/** A set counts towards volume and records only if it was completed with real reps. */
export function isValidSet(s: WorkoutSet): boolean {
  return s.completed && Number.isFinite(s.reps) && Number.isFinite(s.weight_kg) && s.reps > 0 && s.weight_kg >= 0;
}

export function setVolume(s: WorkoutSet): number {
  return isValidSet(s) ? s.weight_kg * s.reps : 0;
}

export function workoutVolume(w: WorkoutSession): number {
  return w.exercises.reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + setVolume(set), 0), 0);
}

export function validSetCount(w: WorkoutSession): number {
  return w.exercises.reduce((n, ex) => n + ex.sets.filter(isValidSet).length, 0);
}

/**
 * Estimated one-rep max (Epley). Only estimated for loaded sets of 1–12 reps,
 * where the formula is reasonably accurate.
 */
export function estimateOneRepMax(weight: number, reps: number): number | null {
  if (!(weight > 0) || !(reps >= 1) || reps > 12) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export type RecordEntry = { value: number; weight: number; reps: number; date: string; workoutId: string };

export type PersonalRecord = {
  exerciseId: string;
  maxWeight: RecordEntry | null;
  previousMaxWeight: RecordEntry | null;
  maxReps: RecordEntry | null;
  bestOneRepMax: RecordEntry | null;
  lastPerformance: { date: string; topWeight: number; topReps: number; volume: number } | null;
  sessions: number;
};

function chronological(workouts: WorkoutSession[]): WorkoutSession[] {
  return [...workouts].sort((a, b) =>
    a.performed_on === b.performed_on ? a.created_at.localeCompare(b.created_at) : a.performed_on.localeCompare(b.performed_on));
}

/** Personal records per exercise, computed only from valid completed sets. */
export function personalRecords(workouts: WorkoutSession[]): Map<string, PersonalRecord> {
  const records = new Map<string, PersonalRecord>();
  for (const w of chronological(workouts)) {
    for (const ex of w.exercises) {
      const valid = ex.sets.filter(isValidSet);
      if (!valid.length) continue;
      let r = records.get(ex.exercise_id);
      if (!r) {
        r = { exerciseId: ex.exercise_id, maxWeight: null, previousMaxWeight: null, maxReps: null, bestOneRepMax: null, lastPerformance: null, sessions: 0 };
        records.set(ex.exercise_id, r);
      }
      r.sessions += 1;
      let top: WorkoutSet = valid[0];
      for (const s of valid) {
        const entry = (value: number): RecordEntry => ({ value, weight: s.weight_kg, reps: s.reps, date: w.performed_on, workoutId: w.id });
        if (s.weight_kg > 0 && (!r.maxWeight || s.weight_kg > r.maxWeight.value)) {
          if (r.maxWeight && r.maxWeight.workoutId !== w.id) r.previousMaxWeight = r.maxWeight;
          r.maxWeight = entry(s.weight_kg);
        }
        if (!r.maxReps || s.reps > r.maxReps.value) r.maxReps = entry(s.reps);
        const orm = estimateOneRepMax(s.weight_kg, s.reps);
        if (orm !== null && (!r.bestOneRepMax || orm > r.bestOneRepMax.value)) r.bestOneRepMax = entry(orm);
        if (s.weight_kg > top.weight_kg || (s.weight_kg === top.weight_kg && s.reps > top.reps)) top = s;
      }
      r.lastPerformance = {
        date: w.performed_on, topWeight: top.weight_kg, topReps: top.reps,
        volume: valid.reduce((sum, s) => sum + s.weight_kg * s.reps, 0),
      };
    }
  }
  return records;
}

/** Per-session history for one exercise (for performance charts). */
export function exerciseHistory(workouts: WorkoutSession[], exerciseId: string) {
  const out: { date: string; label: string; topWeight: number; oneRepMax: number | null; volume: number }[] = [];
  for (const w of chronological(workouts)) {
    const sets = w.exercises.filter(e => e.exercise_id === exerciseId).flatMap(e => e.sets).filter(isValidSet);
    if (!sets.length) continue;
    const orms = sets.map(s => estimateOneRepMax(s.weight_kg, s.reps)).filter((x): x is number => x !== null);
    out.push({
      date: w.performed_on,
      label: format(fromIso(w.performed_on), "dd MMM"),
      topWeight: Math.max(...sets.map(s => s.weight_kg)),
      oneRepMax: orms.length ? Math.max(...orms) : null,
      volume: sets.reduce((sum, s) => sum + s.weight_kg * s.reps, 0),
    });
  }
  return out;
}

/** Valid completed sets per muscle group. */
export function muscleDistribution(workouts: WorkoutSession[], exercises: Exercise[]) {
  const byId = new Map(exercises.map(e => [e.id, e]));
  const counts = new Map<string, number>();
  for (const w of workouts) for (const ex of w.exercises) {
    const n = ex.sets.filter(isValidSet).length;
    if (!n) continue;
    const group = byId.get(ex.exercise_id)?.muscle_group ?? "Other";
    counts.set(group, (counts.get(group) ?? 0) + n);
  }
  return [...counts.entries()].map(([group, sets]) => ({ group, sets })).sort((a, b) => b.sets - a.sets);
}

export function weeklyTrend(workouts: WorkoutSession[], weeks = 12, now = new Date()) {
  const start = startOfWeek(subWeeks(now, weeks - 1), { weekStartsOn: 1 });
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const s = startOfWeek(subWeeks(now, weeks - 1 - i), { weekStartsOn: 1 });
    return { key: isoDate(s), label: format(s, "dd MMM"), workouts: 0, volume: 0 };
  });
  const index = new Map(buckets.map((b, i) => [b.key, i]));
  for (const w of workouts) {
    const d = fromIso(w.performed_on);
    if (d < start) continue;
    const i = index.get(isoDate(startOfWeek(d, { weekStartsOn: 1 })));
    if (i === undefined) continue;
    buckets[i].workouts += 1;
    buckets[i].volume += workoutVolume(w);
  }
  return buckets;
}

export function monthlyTrend(workouts: WorkoutSession[], months = 6, now = new Date()) {
  const buckets = Array.from({ length: months }, (_, i) => {
    const s = startOfMonth(subMonths(now, months - 1 - i));
    return { key: format(s, "yyyy-MM"), label: format(s, "MMM yy"), workouts: 0, volume: 0 };
  });
  const index = new Map(buckets.map((b, i) => [b.key, i]));
  for (const w of workouts) {
    const i = index.get(w.performed_on.slice(0, 7));
    if (i === undefined) continue;
    buckets[i].workouts += 1;
    buckets[i].volume += workoutVolume(w);
  }
  return buckets;
}

export function averageDuration(workouts: WorkoutSession[]): number | null {
  const d = workouts.map(w => w.duration_minutes).filter((x): x is number => typeof x === "number" && x > 0);
  return d.length ? d.reduce((a, b) => a + b, 0) / d.length : null;
}

export function workoutTitle(w: Pick<WorkoutSession, "name" | "workout_type">): string {
  return w.name?.trim() || w.workout_type;
}
