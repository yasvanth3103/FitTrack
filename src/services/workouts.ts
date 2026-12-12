import type { Exercise, WorkoutExercise, WorkoutSession, WorkoutSet, WorkoutStatus } from "../types";
import { toNullableNumber, toNumber } from "../utils/format";
import { db, unwrap } from "./client";

// ------------------------------------------------------------- exercises
export type ExerciseInput = Omit<Exercise, "id" | "user_id">;

export async function listExercises(): Promise<Exercise[]> {
  const rows = unwrap(await db().from("exercises").select("id,user_id,name,muscle_group,equipment,category,description,instructions").order("name"));
  return (rows ?? []) as Exercise[];
}
export async function createExercise(input: ExerciseInput): Promise<Exercise> {
  return unwrap(await db().from("exercises").insert(input).select().single()) as Exercise;
}
export async function updateExercise(id: string, input: ExerciseInput): Promise<Exercise> {
  return unwrap(await db().from("exercises").update(input).eq("id", id).select().single()) as Exercise;
}
export async function deleteExercise(id: string): Promise<void> {
  unwrap(await db().from("exercises").delete().eq("id", id));
}

// ------------------------------------------------------------- workouts
const WORKOUT_SELECT =
  "id,performed_on,workout_type,name,duration_minutes,notes,status,completed_at,created_at," +
  "workout_exercises(id,exercise_id,sort_order,notes,workout_sets(set_number,weight_kg,reps,completed))";

type SetRow = { set_number: number; weight_kg: unknown; reps: unknown; completed: boolean };
type ExerciseRow = { id: string; exercise_id: string; sort_order: number; notes: string | null; workout_sets: SetRow[] | null };
type WorkoutRow = Omit<WorkoutSession, "exercises" | "duration_minutes"> & { duration_minutes: unknown; workout_exercises: ExerciseRow[] | null };

function toWorkout(r: WorkoutRow): WorkoutSession {
  const exercises: WorkoutExercise[] = (r.workout_exercises ?? [])
    .map(e => ({
      id: e.id, exercise_id: e.exercise_id, sort_order: e.sort_order, notes: e.notes,
      sets: (e.workout_sets ?? [])
        .map((s): WorkoutSet => ({ set_number: s.set_number, weight_kg: toNumber(s.weight_kg), reps: toNumber(s.reps), completed: !!s.completed }))
        .sort((a, b) => a.set_number - b.set_number),
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
  return {
    id: r.id, performed_on: r.performed_on, workout_type: r.workout_type, name: r.name,
    duration_minutes: toNullableNumber(r.duration_minutes), notes: r.notes,
    status: r.status === "in_progress" ? "in_progress" : "completed",
    completed_at: r.completed_at, created_at: r.created_at, exercises,
  };
}

export async function listWorkouts(): Promise<WorkoutSession[]> {
  const rows = unwrap(await db().from("workout_sessions").select(WORKOUT_SELECT)
    .order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(1000));
  return ((rows ?? []) as unknown as WorkoutRow[]).map(toWorkout);
}

export async function getWorkout(id: string): Promise<WorkoutSession> {
  const row = unwrap(await db().from("workout_sessions").select(WORKOUT_SELECT).eq("id", id).single());
  return toWorkout(row as unknown as WorkoutRow);
}

export type WorkoutDetailsInput = {
  name: string; workout_type: string; performed_on: string; duration_minutes: number | null; notes: string | null;
};

export async function createWorkout(input: WorkoutDetailsInput): Promise<WorkoutSession> {
  const row = unwrap(await db().from("workout_sessions").insert({ ...input, status: "in_progress" }).select("id").single<{ id: string }>());
  return getWorkout(row.id);
}

export async function updateWorkoutDetails(id: string, input: WorkoutDetailsInput): Promise<void> {
  unwrap(await db().from("workout_sessions").update(input).eq("id", id));
}

export async function setWorkoutStatus(id: string, status: WorkoutStatus, durationMinutes?: number | null): Promise<void> {
  const patch: Record<string, unknown> = { status, completed_at: status === "completed" ? new Date().toISOString() : null };
  if (durationMinutes !== undefined) patch.duration_minutes = durationMinutes;
  unwrap(await db().from("workout_sessions").update(patch).eq("id", id));
}

/** Replace all exercises and sets of a workout in one database transaction. */
export async function saveWorkoutExercises(workoutId: string, exercises: Pick<WorkoutExercise, "exercise_id" | "notes" | "sets">[]): Promise<void> {
  const payload = exercises.map(e => ({
    exercise_id: e.exercise_id, notes: e.notes ?? null,
    sets: e.sets.map(s => ({ weight_kg: s.weight_kg, reps: s.reps, completed: s.completed })),
  }));
  unwrap(await db().rpc("save_workout_exercises", { p_workout_id: workoutId, p_exercises: payload }));
}

export async function deleteWorkout(id: string): Promise<void> {
  unwrap(await db().from("workout_sessions").delete().eq("id", id));
}
