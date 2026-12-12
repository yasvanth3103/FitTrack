export type Profile = {
  id: string;
  full_name: string | null;
  goal_weight_kg: number | null;
  daily_calorie_target: number;
  daily_protein_target_g: number;
  daily_carbs_target_g: number;
  daily_fat_target_g: number;
  water_target_ml: number;
  sleep_target_hours: number;
  step_target: number;
};

export type BodyMeasurement = {
  id: string;
  measured_on: string;
  weight_kg: number | null;
  height_cm: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  neck_cm: number | null;
  body_fat_pct: number | null;
  notes: string | null;
};

export const MEAL_TYPES = ["Breakfast", "Lunch", "Snacks", "Dinner"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type FoodEntry = {
  id: string;
  eaten_on: string;
  eaten_at: string | null;
  meal_type: MealType;
  food_name: string;
  quantity: number;
  quantity_unit: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
};

export const WORKOUT_TYPES = ["Push", "Pull", "Legs", "Upper", "Lower", "Full Body", "Cardio", "Other"] as const;
export const MUSCLE_GROUPS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Glutes", "Calves", "Core", "Full Body", "Cardio", "Other"] as const;
export const EQUIPMENT_TYPES = ["Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Kettlebell", "Band", "Other"] as const;
export const EXERCISE_CATEGORIES = ["Compound", "Isolation", "Core", "Cardio", "Mobility"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export type Exercise = {
  id: string;
  user_id: string | null; // null = built-in
  name: string;
  muscle_group: MuscleGroup;
  equipment: (typeof EQUIPMENT_TYPES)[number];
  category: (typeof EXERCISE_CATEGORIES)[number];
  description: string | null;
  instructions: string | null;
};

export type WorkoutSet = {
  set_number: number;
  weight_kg: number;
  reps: number;
  completed: boolean;
};

export type WorkoutExercise = {
  id: string;
  exercise_id: string;
  sort_order: number;
  notes: string | null;
  sets: WorkoutSet[];
};

export type WorkoutStatus = "in_progress" | "completed";

export type WorkoutSession = {
  id: string;
  performed_on: string;
  workout_type: string;
  name: string | null;
  duration_minutes: number | null;
  notes: string | null;
  status: WorkoutStatus;
  completed_at: string | null;
  created_at: string;
  exercises: WorkoutExercise[];
};

export type DailyHabit = {
  id: string;
  tracked_on: string;
  water_ml: number;
  sleep_hours: number | null;
  steps: number | null;
  notes: string | null;
};

export type ProgressPhoto = {
  id: string;
  taken_on: string;
  storage_path: string;
  caption: string | null;
  content_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

export type DateRange = { from: string; to: string };
