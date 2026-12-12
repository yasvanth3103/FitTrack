import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { BodyMeasurement, DailyHabit, Exercise, FoodEntry, Profile, ProgressPhoto, WorkoutSession } from "../types";
import { errorMessage, isSchemaError } from "../services/client";
import { getProfile, listFoods, listHabits, listMeasurements } from "../services/fitness";
import { listExercises, listWorkouts } from "../services/workouts";
import { listPhotos } from "../services/photos";

type Collections = {
  profile: Profile | null;
  workouts: WorkoutSession[];
  exercises: Exercise[];
  foods: FoodEntry[];
  measurements: BodyMeasurement[];
  habits: DailyHabit[];
  photos: ProgressPhoto[];
};
type Key = Exclude<keyof Collections, "profile">;

type DataContextValue = Collections & {
  userId: string;
  loading: boolean;
  error: string;
  schemaMissing: boolean;
  reloadAll: () => Promise<void>;
  refresh: (...keys: Key[]) => Promise<void>;
  setProfile: (p: Profile) => void;
};

const loaders: { [K in Key]: () => Promise<Collections[K]> } = {
  workouts: listWorkouts, exercises: listExercises, foods: listFoods,
  measurements: listMeasurements, habits: listHabits, photos: listPhotos,
};

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [data, setData] = useState<Collections>({ profile: null, workouts: [], exercises: [], foods: [], measurements: [], habits: [], photos: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [schemaMissing, setSchemaMissing] = useState(false);

  const reloadAll = useCallback(async () => {
    setLoading(true); setError(""); setSchemaMissing(false);
    const keys = Object.keys(loaders) as Key[];
    const results = await Promise.allSettled([getProfile(userId), ...keys.map(k => loaders[k]())]);
    const next: Partial<Collections> = {};
    const failures: unknown[] = [];
    results.forEach((r, i) => {
      if (r.status === "rejected") { failures.push(r.reason); return; }
      if (i === 0) next.profile = r.value as Profile;
      else (next as Record<string, unknown>)[keys[i - 1]] = r.value;
    });
    setData(prev => ({ ...prev, ...next }));
    if (failures.some(isSchemaError)) setSchemaMissing(true);
    else if (failures.length) setError(errorMessage(failures[0]));
    setLoading(false);
  }, [userId]);

  const refresh = useCallback(async (...keys: Key[]) => {
    const values = await Promise.all(keys.map(k => loaders[k]()));
    setData(prev => {
      const next = { ...prev };
      keys.forEach((k, i) => { (next as Record<string, unknown>)[k] = values[i]; });
      return next;
    });
  }, []);

  const setProfile = useCallback((p: Profile) => setData(prev => ({ ...prev, profile: p })), []);

  useEffect(() => { void reloadAll(); }, [reloadAll]);

  const value = useMemo(() => ({ ...data, userId, loading, error, schemaMissing, reloadAll, refresh, setProfile }),
    [data, userId, loading, error, schemaMissing, reloadAll, refresh, setProfile]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}
