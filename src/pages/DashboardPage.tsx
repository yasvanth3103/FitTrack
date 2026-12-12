import { useMemo } from "react";
import { startOfWeek } from "date-fns";
import { Activity, Apple, BarChart3, Beef, Camera, ChevronRight, Droplets, Dumbbell, Flame, Moon, Play, Plus, Ruler, Scale, TrendingDown, Utensils, Weight } from "lucide-react";
import type { PageKey } from "../hooks/useRoute";
import { useData } from "../hooks/useData";
import { useSignedUrls } from "../hooks/useSignedUrls";
import { isoDate, pretty, showDate, signed } from "../utils/format";
import { averageSleep, bucketer, inRange, macroDistribution, nutritionTotals, sortMeasurements } from "../utils/metrics";
import { workoutTitle, workoutVolume } from "../utils/workoutStats";
import { RangeFilter, useRangeFilter } from "../components/common/RangeFilter";
import { BarsChart, MacroDonut, TrendChart } from "../components/common/Charts";
import { Card, EmptyState, Metric } from "../components/common/ui";
import { PhotoThumb } from "../components/progress/PhotoGallery";

export function DashboardPage({ navigate }: { navigate: (p: PageKey, id?: string) => void }) {
  const { workouts, foods, measurements, habits, photos, profile, exercises } = useData();
  const filter = useRangeFilter("30d");
  const { range } = filter;
  const today = isoDate();

  const d = useMemo(() => {
    const completed = workouts.filter(w => w.status === "completed");
    const rangeWorkouts = completed.filter(w => inRange(w.performed_on, range));
    const rangeFoods = foods.filter(f => inRange(f.eaten_on, range));
    const rangeHabits = habits.filter(h => inRange(h.tracked_on, range));
    const weights = sortMeasurements(measurements).filter(m => m.weight_kg != null);
    const rangeWeights = weights.filter(m => inRange(m.measured_on, range));
    const b = bucketer(range);

    const freq = new Map(b.keys.map(k => [k, { workouts: 0, volume: 0 }]));
    for (const w of rangeWorkouts) { const x = freq.get(b.key(w.performed_on)); if (x) { x.workouts += 1; x.volume += workoutVolume(w); } }
    const cal = new Map(b.keys.map(k => [k, { calories: 0, days: new Set<string>() }]));
    for (const f of rangeFoods) { const x = cal.get(b.key(f.eaten_on)); if (x) { x.calories += f.calories; x.days.add(f.eaten_on); } }
    const perDay = b.daily;

    const todayFoods = nutritionTotals(foods.filter(f => f.eaten_on === today));
    const weekStart = isoDate(startOfWeek(new Date(), { weekStartsOn: 1 }));
    return {
      rangeWorkouts, rangeFoods,
      current: weights.at(-1) ?? null,
      start: rangeWeights[0] ?? null,
      end: rangeWeights.at(-1) ?? null,
      weightChart: rangeWeights.map(m => ({ label: showDate(m.measured_on, "dd MMM"), weight: m.weight_kg })),
      freqChart: b.keys.map(k => ({ label: b.label(k), workouts: freq.get(k)!.workouts, volume: Math.round(freq.get(k)!.volume) })),
      calChart: b.keys.map(k => {
        const x = cal.get(k)!;
        return { label: b.label(k), calories: perDay ? Math.round(x.calories) : x.days.size ? Math.round(x.calories / x.days.size) : 0 };
      }),
      perDay,
      macros: macroDistribution(nutritionTotals(rangeFoods)),
      weekWorkouts: completed.filter(w => w.performed_on >= weekStart && w.performed_on <= today).length,
      todayFoods,
      todayHabit: habits.find(h => h.tracked_on === today),
      avgSleep: averageSleep(rangeHabits),
      inProgress: workouts.find(w => w.status === "in_progress"),
    };
  }, [workouts, foods, measurements, habits, range, today]);

  const recentPhotos = photos.slice(0, 4);
  const { urls } = useSignedUrls(recentPhotos.map(p => p.storage_path));
  const exerciseName = new Map(exercises.map(e => [e.id, e.name]));
  const latestMeasurement = sortMeasurements(measurements).at(-1);
  const change = d.start && d.end && d.start.id !== d.end.id ? Number(d.end.weight_kg) - Number(d.start.weight_kg) : null;
  const calorieTarget = profile?.daily_calorie_target ?? 2200;
  const proteinTarget = profile?.daily_protein_target_g ?? 140;
  const waterTarget = profile?.water_target_ml ?? 2500;
  const anyData = workouts.length + foods.length + measurements.length + habits.length > 0;

  return <div className="page-stack">
    <div className="welcome-row">
      <div><h2>{profile?.full_name ? `Welcome back, ${profile.full_name.split(" ")[0]}.` : "Good things take consistency."}</h2><p>Here's a snapshot of your progress. Keep showing up for yourself.</p></div>
      <RangeFilter {...filter}/>
    </div>

    {d.inProgress && <div className="resume-banner"><Play size={18}/>
      <span><strong>Workout in progress: {workoutTitle(d.inProgress)}</strong><small>Started {showDate(d.inProgress.performed_on, "dd MMM")} · {d.inProgress.exercises.length} exercise{d.inProgress.exercises.length === 1 ? "" : "s"}</small></span>
      <button className="btn btn-primary btn-sm" onClick={() => navigate("workouts", d.inProgress!.id)}>Resume</button></div>}

    {!anyData && <Card className="onboarding"><EmptyState icon={Activity} title="Welcome to FitTrack" text="Start by logging a workout, a meal, your weight or today's habits. Your dashboard fills in as you go."
      action={<div className="quick-row">
        <button className="btn btn-primary" onClick={() => navigate("workouts")}><Dumbbell size={15}/> Start workout</button>
        <button className="btn btn-ghost" onClick={() => navigate("nutrition")}><Utensils size={15}/> Log food</button>
        <button className="btn btn-ghost" onClick={() => navigate("body")}><Weight size={15}/> Add weight</button>
      </div>}/></Card>}

    <div className="metrics-grid metrics-grid-wide">
      <Metric label="Current weight" value={d.current ? pretty(Number(d.current.weight_kg), 1) : "—"} unit="kg" icon={Scale} note={d.current ? `Recorded ${showDate(d.current.measured_on, "dd MMM")}` : "No weight logged"}/>
      <Metric label="Starting weight" value={d.start ? pretty(Number(d.start.weight_kg), 1) : "—"} unit="kg" icon={Weight} note={d.start ? `First entry in period · ${showDate(d.start.measured_on, "dd MMM")}` : "No entries in period"}/>
      <Metric label="Weight change" value={change != null ? signed(change) : "—"} unit="kg" icon={TrendingDown} note={change != null ? "Across selected period" : "Needs 2 entries in period"}/>
      <Metric label="Workouts" value={pretty(d.rangeWorkouts.length)} icon={Dumbbell} note="Completed in period"/>
      <Metric label="This week" value={pretty(d.weekWorkouts)} unit="workouts" icon={BarChart3} note="Since Monday"/>
      <Metric label="Calories today" value={pretty(d.todayFoods.calories)} unit={`/ ${pretty(calorieTarget)}`} icon={Flame}
        note={`${pretty(Math.abs(calorieTarget - d.todayFoods.calories))} kcal ${d.todayFoods.calories <= calorieTarget ? "remaining" : "over"}`} tone={d.todayFoods.calories <= calorieTarget ? "good" : "bad"}/>
      <Metric label="Protein today" value={pretty(d.todayFoods.protein, 1)} unit={`/ ${proteinTarget} g`} icon={Beef} note={`${pretty(Math.min(100, (d.todayFoods.protein / Math.max(1, proteinTarget)) * 100))}% of goal`}/>
      <Metric label="Water today" value={d.todayHabit ? pretty(d.todayHabit.water_ml / 1000, 2) : "—"} unit={`/ ${pretty(waterTarget / 1000, 1)} L`} icon={Droplets} note={d.todayHabit ? "Logged today" : "Log in Habits"}/>
      <Metric label="Average sleep" value={d.avgSleep != null ? pretty(d.avgSleep, 1) : "—"} unit="hrs" icon={Moon} note={d.avgSleep != null ? "Across selected period" : "No sleep logged in period"}/>
    </div>

    <div className="content-grid">
      <Card title="Weight progression" subtitle="Recorded body weight in the selected period">
        {d.weightChart.length >= 2 ? <TrendChart data={d.weightChart} x="label" y="weight" unit="kg" name="Weight" target={profile?.goal_weight_kg}/>
          : <EmptyState icon={Scale} title="Not enough weight data" text="Log your weight at least twice in this period to see a trend."
              action={<button className="btn btn-ghost btn-sm" onClick={() => navigate("body")}><Plus size={14}/> Add weight</button>}/>}
      </Card>
      <Card title="Macro distribution" subtitle="Share of calories logged in the period">
        {d.macros.length ? <MacroDonut data={d.macros}/> : <EmptyState icon={Apple} title="No macros logged" text="Add meals with protein, carbs and fat."/>}
      </Card>
    </div>

    <div className="content-grid equal">
      <Card title="Workout frequency" subtitle={d.perDay ? "Completed workouts per day" : "Completed workouts per week"}>
        {d.rangeWorkouts.length ? <BarsChart data={d.freqChart} x="label" y="workouts" name="Workouts" unit="workouts"/>
          : <EmptyState icon={Dumbbell} title="No workouts in this period" text="Completed workouts will appear here."/>}
      </Card>
      <Card title="Training volume" subtitle={`kg lifted (weight × reps) per ${d.perDay ? "day" : "week"}`}>
        {d.freqChart.some(x => x.volume > 0) ? <BarsChart data={d.freqChart} x="label" y="volume" name="Volume" unit="kg" color="#3f8f73"/>
          : <EmptyState icon={BarChart3} title="No training volume yet" text="Log weights and reps and mark sets as done."/>}
      </Card>
    </div>

    <Card title="Calorie intake" subtitle={d.perDay ? "Calories logged per day" : "Average daily calories per week (logged days only)"}>
      {d.rangeFoods.length ? <BarsChart data={d.calChart} x="label" y="calories" name="Calories" unit="kcal" target={calorieTarget} color="#d69a3d"/>
        : <EmptyState icon={Flame} title="No food logged in this period" text="Add meals in Nutrition to see your intake."/>}
    </Card>

    <div className="content-grid equal">
      <Card title="Recent workouts" action={<button className="link-button" onClick={() => navigate("workouts")}>View all <ChevronRight size={14}/></button>}>
        {workouts.length ? <ul className="activity-list">{workouts.slice(0, 5).map(w => <li key={w.id}><button onClick={() => navigate("workouts", w.id)}>
          <span className="quick-icon green"><Dumbbell size={16}/></span>
          <span><strong>{workoutTitle(w)}</strong><small>{showDate(w.performed_on, "dd MMM")} · {w.exercises.map(e => exerciseName.get(e.exercise_id)).filter(Boolean).slice(0, 3).join(", ") || w.workout_type}</small></span>
          <span className="activity-value">{pretty(workoutVolume(w))} kg</span></button></li>)}</ul>
          : <EmptyState icon={Dumbbell} title="No workouts yet" text="Your latest sessions will show here."/>}
      </Card>
      <Card title="Recent food" action={<button className="link-button" onClick={() => navigate("nutrition")}>View diary <ChevronRight size={14}/></button>}>
        {foods.length ? <ul className="activity-list">{[...foods].sort((a, b) => (b.eaten_on + (b.eaten_at ?? "") + b.created_at).localeCompare(a.eaten_on + (a.eaten_at ?? "") + a.created_at)).slice(0, 5).map(f => <li key={f.id}><div>
          <span className="quick-icon peach"><Utensils size={16}/></span>
          <span><strong>{f.food_name}</strong><small>{showDate(f.eaten_on, "dd MMM")} · {f.meal_type}</small></span>
          <span className="activity-value">{pretty(f.calories)} kcal</span></div></li>)}</ul>
          : <EmptyState icon={Utensils} title="No food entries yet" text="Meals you log will show here."/>}
      </Card>
    </div>

    <div className="content-grid equal">
      <Card title="Latest measurements" action={<button className="link-button" onClick={() => navigate("body")}>Body progress <ChevronRight size={14}/></button>}>
        {latestMeasurement ? <>
          <p className="helper">Recorded {showDate(latestMeasurement.measured_on, "EEEE, dd MMM yyyy")}</p>
          <dl className="measure-grid">{([["Weight", latestMeasurement.weight_kg, "kg"], ["Body fat", latestMeasurement.body_fat_pct, "%"], ["Chest", latestMeasurement.chest_cm, "cm"], ["Waist", latestMeasurement.waist_cm, "cm"], ["Hips", latestMeasurement.hips_cm, "cm"], ["Arm", latestMeasurement.arm_cm, "cm"], ["Thigh", latestMeasurement.thigh_cm, "cm"], ["Neck", latestMeasurement.neck_cm, "cm"]] as const)
            .filter(([, v]) => v != null).map(([l, v, u]) => <div key={l}><dt>{l}</dt><dd>{pretty(Number(v), 1)} {u}</dd></div>)}</dl>
        </> : <EmptyState icon={Ruler} title="No measurements yet" text="Add your first body measurement."/>}
      </Card>
      <Card title="Recent progress photos" action={<button className="link-button" onClick={() => navigate("body")}>Gallery <ChevronRight size={14}/></button>}>
        {recentPhotos.length ? <div className="photo-grid photo-grid-small">{recentPhotos.map(p => <PhotoThumb key={p.id} photo={p} url={urls[p.storage_path]} onClick={() => navigate("body")}/>)}</div>
          : <EmptyState icon={Camera} title="No photos yet" text="Upload progress photos in Body Progress."/>}
      </Card>
    </div>
  </div>;
}
