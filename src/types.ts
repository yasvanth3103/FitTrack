export type Profile = {
  id: string;
  full_name: string | null;
  goal_weight_kg: number | null;
  daily_calorie_target: number;
  daily_protein_target_g: number;
  daily_carbs_target_g: number;
  daily_fat_target_g: number;
};

export type BodyMeasurement = {
  id: string; measured_on: string; weight_kg: number | null;
  chest_cm: number | null; waist_cm: number | null; hips_cm: number | null;
  arm_cm: number | null; thigh_cm: number | null; notes: string | null;
};

export type FoodEntry = {
  id: string; eaten_on: string; meal_type: string; food_name: string;
  quantity: number; quantity_unit: string; calories: number;
  protein_g: number; carbs_g: number; fat_g: number;
};

export type WorkoutSession = {
  id: string; performed_on: string; workout_type: string;
  duration_minutes: number | null; notes: string | null;
};

export type DailyHabit = {
  id: string; tracked_on: string; water_ml: number;
  sleep_hours: number | null; steps: number | null; notes: string | null;
};

export type Exercise = {
  id: string; workout_session_id: string; exercise_name: string; sort_order: number;
};

export type WorkoutSet = {
  id: string; workout_exercise_id: string; set_number: number;
  reps: number; weight_kg: number;
};
