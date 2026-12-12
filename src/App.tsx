import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity, Apple, ArrowDownRight, ArrowUpRight, CalendarDays, Check,
  ChevronDown, CircleHelp, Clock3, Droplets, Dumbbell, Footprints,
  HeartPulse, LayoutDashboard, LogOut, Menu, Plus, Scale, Settings,
  ShieldCheck, Sparkles, Target, TrendingUp, Utensils, Weight, X
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { format, subDays, startOfWeek, addDays } from "date-fns";
import { isSupabaseConfigured, supabase, supabaseConfigError } from "./supabase";
import type { Profile, BodyMeasurement, FoodEntry, WorkoutSession, DailyHabit } from "./types";

type Page = "Overview" | "Workouts" | "Nutrition" | "Body Progress" | "Habits";
const today = format(new Date(), "yyyy-MM-dd");
const pages: { name: Page; icon: typeof LayoutDashboard }[] = [
  { name: "Overview", icon: LayoutDashboard }, { name: "Workouts", icon: Dumbbell },
  { name: "Nutrition", icon: Apple }, { name: "Body Progress", icon: Scale },
  { name: "Habits", icon: HeartPulse },
];

function number(value: FormDataEntryValue | null, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function pretty(value: number, digits = 0) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value);
}
function initials(name?: string | null) {
  return (name || "FT").split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase();
}
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}
function SectionTitle({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="section-title"><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</div>;
}
function Metric({ label, value, unit, icon: Icon, trend }: {
  label: string; value: string; unit?: string; icon: typeof Activity; trend?: string;
}) {
  return <Card><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={18}/></span></div>
    <div className="metric-value">{value}<small>{unit}</small></div>
    {trend && <div className="metric-note"><TrendingUp size={14}/>{trend}</div>}
  </Card>;
}
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal"><div className="modal-head"><h3>{title}</h3><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18}/></button></div>{children}</div>
  </div>;
}

export default function App() {
  const [page, setPage] = useState<Page>("Overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [foods, setFoods] = useState<FoodEntry[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutSession[]>([]);
  const [habits, setHabits] = useState<DailyHabit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<"workout" | "food" | "measurement" | "habit" | "profile" | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authError, setAuthError] = useState("");

  const configured = isSupabaseConfigured && !!supabase;

  useEffect(() => {
    if (!configured) { setLoading(false); return; }
    supabase!.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase!.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, [configured]);

  useEffect(() => {
    if (!session?.user?.id) { setLoading(false); return; }
    void loadData();
  }, [session?.user?.id]);

  async function loadData() {
    if (!supabase || !session?.user?.id) return;
    setLoading(true); setError("");
    const uid = session.user.id;
    const [p, m, f, w, h] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("body_measurements").select("*").order("measured_on", { ascending: true }).limit(500),
      supabase.from("food_entries").select("*").order("eaten_on", { ascending: false }).limit(500),
      supabase.from("workout_sessions").select("*").order("performed_on", { ascending: false }).limit(200),
      supabase.from("daily_habits").select("*").order("tracked_on", { ascending: false }).limit(200),
    ]);
    const firstError = [p.error, m.error, f.error, w.error, h.error].find(Boolean);
    if (firstError) setError(firstError.message);
    setProfile(p.data as Profile | null);
    setMeasurements((m.data || []) as BodyMeasurement[]);
    setFoods((f.data || []) as FoodEntry[]);
    setWorkouts((w.data || []) as WorkoutSession[]);
    setHabits((h.data || []) as DailyHabit[]);
    setLoading(false);
  }

  const todayFoods = foods.filter(x => x.eaten_on === today);
  const todayCalories = todayFoods.reduce((s, x) => s + Number(x.calories || 0), 0);
  const todayProtein = todayFoods.reduce((s, x) => s + Number(x.protein_g || 0), 0);
  const todayCarbs = todayFoods.reduce((s, x) => s + Number(x.carbs_g || 0), 0);
  const todayFat = todayFoods.reduce((s, x) => s + Number(x.fat_g || 0), 0);
  const latestWeight = [...measurements].reverse().find(x => x.weight_kg != null)?.weight_kg;
  const previousWeight = [...measurements].reverse().filter(x => x.weight_kg != null)[1]?.weight_kg;
  const weightDelta = latestWeight != null && previousWeight != null ? latestWeight - previousWeight : null;
  const todayHabit = habits.find(x => x.tracked_on === today);
  const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const weekWorkouts = workouts.filter(x => x.performed_on >= weekStart && x.performed_on <= today).length;
  const calorieTarget = profile?.daily_calorie_target || 2200;
  const proteinTarget = profile?.daily_protein_target_g || 140;
  const caloriePct = Math.min(100, (todayCalories / calorieTarget) * 100);
  const chartData = useMemo(() => {
    const byDay = new Map(measurements.filter(x => x.weight_kg != null).map(x => [x.measured_on, Number(x.weight_kg)]));
    return Array.from({ length: 14 }, (_, i) => {
      const day = format(subDays(new Date(), 13 - i), "yyyy-MM-dd");
      return { day: format(new Date(`${day}T00:00:00`), "dd MMM"), weight: byDay.get(day) ?? null };
    }).filter(x => x.weight !== null);
  }, [measurements]);

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase || !session) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const payload = {
      id: session.user.id, full_name: String(fd.get("full_name") || ""),
      goal_weight_kg: fd.get("goal_weight_kg") ? number(fd.get("goal_weight_kg")) : null,
      daily_calorie_target: number(fd.get("daily_calorie_target"), 2200),
      daily_protein_target_g: number(fd.get("daily_protein_target_g"), 140),
      daily_carbs_target_g: number(fd.get("daily_carbs_target_g"), 220),
      daily_fat_target_g: number(fd.get("daily_fat_target_g"), 70),
    };
    const { error } = await supabase.from("profiles").upsert(payload);
    setBusy(false);
    if (error) { setError(error.message); return; }
    setProfile(payload as Profile); setModal(null); setNotice("Profile settings saved.");
  }

  async function saveMeasurement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const payload = {
      measured_on: String(fd.get("measured_on") || today),
      weight_kg: fd.get("weight_kg") ? number(fd.get("weight_kg")) : null,
      chest_cm: fd.get("chest_cm") ? number(fd.get("chest_cm")) : null,
      waist_cm: fd.get("waist_cm") ? number(fd.get("waist_cm")) : null,
      hips_cm: fd.get("hips_cm") ? number(fd.get("hips_cm")) : null,
      arm_cm: fd.get("arm_cm") ? number(fd.get("arm_cm")) : null,
      thigh_cm: fd.get("thigh_cm") ? number(fd.get("thigh_cm")) : null,
      notes: String(fd.get("notes") || "") || null,
    };
    const { error } = await supabase.from("body_measurements").upsert(payload, { onConflict: "user_id,measured_on" });
    setBusy(false); if (error) { setError(error.message); return; }
    setModal(null); setNotice("Body progress saved."); await loadData();
  }

  async function saveFood(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const payload = {
      eaten_on: String(fd.get("eaten_on") || today), meal_type: String(fd.get("meal_type")),
      food_name: String(fd.get("food_name")), quantity: number(fd.get("quantity"), 1),
      quantity_unit: String(fd.get("quantity_unit") || "serving"),
      calories: number(fd.get("calories")), protein_g: number(fd.get("protein_g")),
      carbs_g: number(fd.get("carbs_g")), fat_g: number(fd.get("fat_g")),
    };
    const { error } = await supabase.from("food_entries").insert(payload);
    setBusy(false); if (error) { setError(error.message); return; }
    setModal(null); setNotice("Food entry added."); await loadData();
  }

  async function saveWorkout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const payload = {
      performed_on: String(fd.get("performed_on") || today),
      workout_type: String(fd.get("workout_type")),
      duration_minutes: fd.get("duration_minutes") ? number(fd.get("duration_minutes")) : null,
      notes: String(fd.get("notes") || "") || null,
    };
    const { error } = await supabase.from("workout_sessions").insert(payload);
    setBusy(false); if (error) { setError(error.message); return; }
    setModal(null); setNotice("Workout session saved."); await loadData();
  }

  async function saveHabit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const payload = {
      tracked_on: String(fd.get("tracked_on") || today),
      water_ml: number(fd.get("water_ml")), sleep_hours: fd.get("sleep_hours") ? number(fd.get("sleep_hours")) : null,
      steps: fd.get("steps") ? number(fd.get("steps")) : null, notes: String(fd.get("notes") || "") || null,
    };
    const { error } = await supabase.from("daily_habits").upsert(payload, { onConflict: "user_id,tracked_on" });
    setBusy(false); if (error) { setError(error.message); return; }
    setModal(null); setNotice("Daily habits saved."); await loadData();
  }

  async function signOut() { await supabase?.auth.signOut(); setSession(null); }
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!supabase) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true); setAuthError("");
    const email = String(fd.get("email")); const password = String(fd.get("password"));
    const result = authMode === "signup"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (result.error) setAuthError(result.error.message);
    else if (authMode === "signup" && !result.data.session) setAuthError("Account created. Check your email to confirm, then sign in.");
  }

  if (!configured) return <SetupScreen error={supabaseConfigError} />;
  if (!session) return <AuthScreen mode={authMode} setMode={setAuthMode} onSubmit={signIn} busy={busy} error={authError}/>;
  if (loading) return <div className="loading-screen"><div className="brand-mark"><Activity/></div><p>Loading your fitness data…</p></div>;

  const common = { todayFoods, todayCalories, todayProtein, todayCarbs, todayFat, calorieTarget, proteinTarget, caloriePct, latestWeight, weightDelta, weekWorkouts, measurements, foods, workouts, habits, todayHabit, chartData, profile, setModal, reload: loadData };

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <div className="brand"><div className="brand-mark"><Activity size={21}/></div><span>fittrack</span><button className="mobile-close icon-button" onClick={() => setMobileNav(false)}><X/></button></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{pages.map(({ name, icon: Icon }) => <button key={name} className={`nav-item ${page === name ? "active" : ""}`} onClick={() => { setPage(name); setMobileNav(false); }}><Icon size={18}/><span>{name}</span>{name === "Overview" && <span className="nav-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="tip-card"><div className="tip-icon"><Sparkles size={17}/></div><strong>Consistency wins.</strong><p>Small steps today build stronger habits tomorrow.</p></div>
        <button className="nav-item" onClick={() => setModal("profile")}><Settings size={18}/><span>Profile & goals</span></button>
        <div className="user-row"><div className="avatar">{initials(profile?.full_name || session.user.email)}</div><div className="user-info"><strong>{profile?.full_name || "Your account"}</strong><span>{session.user.email}</span></div><button className="icon-button" onClick={signOut} title="Sign out"><LogOut size={17}/></button></div>
      </div>
    </aside>
    {mobileNav && <div className="nav-scrim" onClick={() => setMobileNav(false)}/>}
    <main className="main-content">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu icon-button" onClick={() => setMobileNav(true)}><Menu/></button><div><div className="eyebrow">{format(new Date(), "EEEE, MMMM d, yyyy")}</div><h1>{page === "Overview" ? "Your fitness overview" : page}</h1></div></div><div className="topbar-actions"><span className="sync-status"><span/> Cloud synced</span><button className="avatar avatar-button" onClick={() => setModal("profile")}>{initials(profile?.full_name || session.user.email)}</button></div></header>
      {(error || notice) && <div className={`notice ${error ? "notice-error" : ""}`}><span>{error || notice}</span><button onClick={() => { setError(""); setNotice(""); }}><X size={15}/></button></div>}
      {page === "Overview" && <Overview {...common}/>}
      {page === "Workouts" && <WorkoutsPage workouts={workouts} setModal={setModal}/>}
      {page === "Nutrition" && <NutritionPage {...common} setModal={setModal}/>}
      {page === "Body Progress" && <BodyPage {...common} setModal={setModal}/>}
      {page === "Habits" && <HabitsPage habits={habits} todayHabit={todayHabit} setModal={setModal}/>}
    </main>
    {modal === "profile" && <Modal title="Profile & daily goals" onClose={() => setModal(null)}><form onSubmit={saveProfile} className="form-grid">
      <label className="field full">Your name<input name="full_name" defaultValue={profile?.full_name || ""} placeholder="Your name"/></label>
      <label className="field">Goal weight (kg)<input name="goal_weight_kg" type="number" step="0.1" defaultValue={profile?.goal_weight_kg ?? ""}/></label>
      <label className="field">Daily calories<input name="daily_calorie_target" type="number" defaultValue={calorieTarget}/></label>
      <label className="field">Protein target (g)<input name="daily_protein_target_g" type="number" defaultValue={proteinTarget}/></label>
      <label className="field">Carbs target (g)<input name="daily_carbs_target_g" type="number" defaultValue={profile?.daily_carbs_target_g ?? 220}/></label>
      <label className="field">Fat target (g)<input name="daily_fat_target_g" type="number" defaultValue={profile?.daily_fat_target_g ?? 70}/></label>
      <div className="form-actions full"><button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save goals"}</button></div>
    </form></Modal>}
    {modal === "measurement" && <Modal title="Log body progress" onClose={() => setModal(null)}><form onSubmit={saveMeasurement} className="form-grid">
      <label className="field">Date<input name="measured_on" type="date" defaultValue={today} required/></label>
      <label className="field">Weight (kg)<input name="weight_kg" type="number" step="0.1" placeholder="e.g. 88.5"/></label>
      {(["chest_cm","waist_cm","hips_cm","arm_cm","thigh_cm"] as const).map(k => <label className="field" key={k}>{k.replace("_cm","").replace("_"," ")} (cm)<input name={k} type="number" step="0.1"/></label>)}
      <label className="field full">Notes<textarea name="notes" rows={2} placeholder="Optional notes"/></label>
      <div className="form-actions full"><button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>Save measurement</button></div>
    </form></Modal>}
    {modal === "food" && <Modal title="Add food entry" onClose={() => setModal(null)}><form onSubmit={saveFood} className="form-grid">
      <label className="field">Date<input name="eaten_on" type="date" defaultValue={today} required/></label>
      <label className="field">Meal<select name="meal_type"><option>Breakfast</option><option>Lunch</option><option>Snacks</option><option>Dinner</option></select></label>
      <label className="field full">Food name<input name="food_name" required placeholder="e.g. Chicken breast and rice"/></label>
      <label className="field">Quantity<input name="quantity" type="number" min="0.1" step="0.1" defaultValue="1" required/></label>
      <label className="field">Unit<input name="quantity_unit" defaultValue="serving"/></label>
      <label className="field">Calories (kcal)<input name="calories" type="number" min="0" required/></label>
      <label className="field">Protein (g)<input name="protein_g" type="number" min="0" step="0.1" defaultValue="0"/></label>
      <label className="field">Carbs (g)<input name="carbs_g" type="number" min="0" step="0.1" defaultValue="0"/></label>
      <label className="field">Fat (g)<input name="fat_g" type="number" min="0" step="0.1" defaultValue="0"/></label>
      <div className="form-actions full"><button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>Add food</button></div>
    </form></Modal>}
    {modal === "workout" && <Modal title="Log workout session" onClose={() => setModal(null)}><form onSubmit={saveWorkout} className="form-grid">
      <label className="field">Date<input name="performed_on" type="date" defaultValue={today} required/></label>
      <label className="field">Workout type<select name="workout_type"><option>Push</option><option>Pull</option><option>Legs</option><option>Upper</option><option>Lower</option><option>Full Body</option><option>Cardio</option><option>Other</option></select></label>
      <label className="field">Duration (minutes)<input name="duration_minutes" type="number" min="1" placeholder="60"/></label>
      <label className="field full">Notes<textarea name="notes" rows={3} placeholder="How did the session go?"/></label>
      <p className="helper full">You can add exercise and set-level details in the next workout-detail iteration. This MVP records sessions and history.</p>
      <div className="form-actions full"><button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>Save workout</button></div>
    </form></Modal>}
    {modal === "habit" && <Modal title="Log daily habits" onClose={() => setModal(null)}><form onSubmit={saveHabit} className="form-grid">
      <label className="field">Date<input name="tracked_on" type="date" defaultValue={today} required/></label>
      <label className="field">Water (ml)<input name="water_ml" type="number" min="0" step="100" defaultValue={todayHabit?.water_ml ?? 2000}/></label>
      <label className="field">Sleep (hours)<input name="sleep_hours" type="number" min="0" max="24" step="0.5" defaultValue={todayHabit?.sleep_hours ?? ""}/></label>
      <label className="field">Steps<input name="steps" type="number" min="0" defaultValue={todayHabit?.steps ?? ""}/></label>
      <label className="field full">Notes<textarea name="notes" rows={2}/></label>
      <div className="form-actions full"><button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>Save habits</button></div>
    </form></Modal>}
  </div>;
}

function Overview(props: any) {
  const { todayCalories, calorieTarget, caloriePct, todayProtein, proteinTarget, latestWeight, weightDelta, weekWorkouts, chartData, setModal, todayHabit } = props;
  return <div className="page-stack">
    <div className="welcome-row"><div><h2>Good things take consistency.</h2><p>Here's a snapshot of your progress. Keep showing up for yourself.</p></div><button className="btn btn-primary" onClick={() => setModal("measurement")}><Plus size={17}/> Log progress</button></div>
    <div className="metrics-grid">
      <Metric label="Current weight" value={latestWeight != null ? pretty(latestWeight, 1) : "—"} unit="kg" icon={Scale} trend={weightDelta == null ? "Add your first entry" : `${weightDelta > 0 ? "+" : ""}${pretty(weightDelta, 1)} kg vs previous`}/>
      <Metric label="Calories today" value={pretty(todayCalories)} unit={`/ ${pretty(calorieTarget)}`} icon={FlameIcon} trend={`${pretty(Math.max(0, calorieTarget - todayCalories))} kcal remaining`}/>
      <Metric label="Workouts this week" value={String(weekWorkouts)} unit="/ 7 days" icon={Dumbbell} trend="Sessions logged this week"/>
      <Metric label="Water today" value={todayHabit ? pretty(todayHabit.water_ml / 1000, 1) : "—"} unit="litres" icon={Droplets} trend={todayHabit ? "Daily habit entry saved" : "Log today's habits"}/>
    </div>
    <div className="content-grid">
      <Card className="chart-card"><div className="card-heading"><div><h3>Weight trend</h3><p>Your latest recorded measurements</p></div><span className="soft-tag">Last 14 days</span></div>
        {chartData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}><defs><linearGradient id="weightFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#15966b" stopOpacity={0.22}/><stop offset="100%" stopColor="#15966b" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid stroke="#edf1ee" vertical={false}/><XAxis dataKey="day" tick={{ fill: "#87938b", fontSize: 11 }} axisLine={false} tickLine={false}/><YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: "#87938b", fontSize: 11 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ border: "1px solid #e5ebe7", borderRadius: 12, boxShadow: "0 8px 24px #1d392010" }} formatter={(v: any) => [`${v} kg`, "Weight"]}/><Area type="monotone" dataKey="weight" stroke="#15966b" strokeWidth={2.5} fill="url(#weightFill)" connectNulls={false}/></AreaChart></ResponsiveContainer></div> : <EmptyState icon={TrendingUp} title="Your progress chart starts here" text="Log your weight to see your trend over time."/>}
      </Card>
      <Card><div className="card-heading"><div><h3>Daily nutrition</h3><p>Calories consumed today</p></div><span className="metric-icon"><Apple size={18}/></span></div>
        <div className="calorie-ring" style={{ "--progress": `${caloriePct}%` } as React.CSSProperties}><div><strong>{pretty(todayCalories)}</strong><span>of {pretty(calorieTarget)} kcal</span></div></div>
        <div className="progress-caption"><span>{pretty(caloriePct)}% of daily goal</span><span>{pretty(Math.max(0, calorieTarget - todayCalories))} left</span></div>
        <div className="macro-list"><Macro label="Protein" value={todayProtein} target={proteinTarget} color="#15966b"/><Macro label="Carbs" value={props.todayCarbs} target={props.profile?.daily_carbs_target_g || 220} color="#d69a3d"/><Macro label="Fat" value={props.todayFat} target={props.profile?.daily_fat_target_g || 70} color="#6d82c4"/></div>
      </Card>
    </div>
    <div className="content-grid lower-grid">
      <Card><div className="card-heading"><div><h3>Quick actions</h3><p>Keep your records up to date</p></div></div><div className="quick-actions">
        <button onClick={() => setModal("workout")}><span className="quick-icon green"><Dumbbell/></span><span><strong>Log workout</strong><small>Record today's session</small></span><Plus size={17}/></button>
        <button onClick={() => setModal("food")}><span className="quick-icon peach"><Utensils/></span><span><strong>Add food</strong><small>Track a meal or snack</small></span><Plus size={17}/></button>
        <button onClick={() => setModal("measurement")}><span className="quick-icon blue"><Weight/></span><span><strong>Body measurement</strong><small>Update your progress</small></span><Plus size={17}/></button>
        <button onClick={() => setModal("habit")}><span className="quick-icon violet"><Droplets/></span><span><strong>Daily habits</strong><small>Water, sleep and steps</small></span><Plus size={17}/></button>
      </div></Card>
      <Card><div className="card-heading"><div><h3>Today's focus</h3><p>A few useful reminders</p></div><Target size={19} className="muted-icon"/></div>
        <div className="focus-list"><div><span className="focus-check"><Check size={14}/></span><span><strong>Log your meals</strong><small>Build an accurate nutrition history</small></span></div><div><span className="focus-check"><Droplets size={14}/></span><span><strong>Stay hydrated</strong><small>Record your water intake</small></span></div><div><span className="focus-check"><CalendarDays size={14}/></span><span><strong>Review your week</strong><small>Check workouts and body trends</small></span></div></div>
      </Card>
    </div>
  </div>;
}
const FlameIcon = Activity;
function Macro({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const pct = Math.min(100, target ? value / target * 100 : 0);
  return <div className="macro-row"><div><span>{label}</span><strong>{pretty(value, 1)}g <small>/ {target}g</small></strong></div><div className="macro-track"><span style={{ width: `${pct}%`, background: color }}/></div></div>;
}
function EmptyState({ icon: Icon, title, text }: { icon: typeof Activity; title: string; text: string }) {
  return <div className="empty-state"><div><Icon size={22}/></div><strong>{title}</strong><p>{text}</p></div>;
}
function WorkoutsPage({ workouts, setModal }: any) {
  return <div className="page-stack"><SectionTitle title="Workout history" subtitle="Keep a record of every session and build consistency." action={<button className="btn btn-primary" onClick={() => setModal("workout")}><Plus size={17}/> Log workout</button>}/>
    <div className="metrics-grid compact"><Metric label="Total sessions" value={String(workouts.length)} icon={Dumbbell}/><Metric label="This month" value={String(workouts.filter((x: any) => x.performed_on.slice(0,7) === today.slice(0,7)).length)} icon={CalendarDays}/><Metric label="Workout types" value={String(new Set(workouts.map((x: any) => x.workout_type)).size)} icon={Activity}/><Metric label="Latest session" value={workouts[0] ? format(new Date(`${workouts[0].performed_on}T00:00:00`), "dd MMM") : "—"} icon={Clock3}/></div>
    <Card><div className="card-heading"><div><h3>All sessions</h3><p>Your saved training history</p></div></div>{workouts.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Workout</th><th>Duration</th><th>Notes</th></tr></thead><tbody>{workouts.map((w: WorkoutSession) => <tr key={w.id}><td>{format(new Date(`${w.performed_on}T00:00:00`), "dd MMM yyyy")}</td><td><span className="type-pill">{w.workout_type}</span></td><td>{w.duration_minutes ? `${w.duration_minutes} min` : "—"}</td><td>{w.notes || "—"}</td></tr>)}</tbody></table></div> : <EmptyState icon={Dumbbell} title="No workouts logged yet" text="Add your first session to start building your training history."/>}</Card>
    <div className="helper-banner"><CircleHelp size={18}/><span><strong>Workout detail note:</strong> This first release tracks workout sessions, type, duration and notes. Exercise-by-exercise sets and personal records are intentionally excluded from this fixed MVP so the project stays deliverable.</span></div>
  </div>;
}
function NutritionPage({ foods, todayCalories, calorieTarget, todayProtein, todayCarbs, todayFat, setModal }: any) {
  const grouped = ["Breakfast","Lunch","Snacks","Dinner"].map(meal => ({ meal, items: foods.filter((f: FoodEntry) => f.eaten_on === today && f.meal_type === meal) }));
  return <div className="page-stack"><SectionTitle title="Nutrition" subtitle="Track what you eat and understand your daily macros." action={<button className="btn btn-primary" onClick={() => setModal("food")}><Plus size={17}/> Add food</button>}/>
    <div className="metrics-grid compact"><Metric label="Calories today" value={pretty(todayCalories)} unit="kcal" icon={FlameIcon}/><Metric label="Protein" value={pretty(todayProtein,1)} unit="g" icon={Activity}/><Metric label="Carbs" value={pretty(todayCarbs,1)} unit="g" icon={Apple}/><Metric label="Fat" value={pretty(todayFat,1)} unit="g" icon={Droplets}/></div>
    <Card><div className="card-heading"><div><h3>Today's food diary</h3><p>{format(new Date(), "EEEE, dd MMMM")}</p></div><span className="soft-tag">{pretty(todayCalories)} / {pretty(calorieTarget)} kcal</span></div>
      {grouped.map(g => <div className="meal-group" key={g.meal}><div className="meal-heading"><strong>{g.meal}</strong><span>{pretty(g.items.reduce((s: number, x: FoodEntry) => s + x.calories, 0))} kcal</span></div>{g.items.length ? g.items.map((f: FoodEntry) => <div className="food-row" key={f.id}><div className="food-dot"><Apple size={16}/></div><div className="food-info"><strong>{f.food_name}</strong><small>{f.quantity} {f.quantity_unit} · P {f.protein_g}g · C {f.carbs_g}g · F {f.fat_g}g</small></div><strong>{pretty(f.calories)} kcal</strong></div>) : <p className="empty-meal">No entries yet</p>}</div>)}
    </Card>
    <p className="helper">Nutrition values are entered by you. FitTrack does not currently connect to a food database or automatically estimate calories.</p>
  </div>;
}
function BodyPage({ measurements, latestWeight, weightDelta, chartData, setModal }: any) {
  const latest = [...measurements].reverse()[0];
  return <div className="page-stack"><SectionTitle title="Body progress" subtitle="Your measurements tell a bigger story than the scale alone." action={<button className="btn btn-primary" onClick={() => setModal("measurement")}><Plus size={17}/> Add measurement</button>}/>
    <div className="metrics-grid compact"><Metric label="Current weight" value={latestWeight != null ? pretty(latestWeight,1) : "—"} unit="kg" icon={Scale}/><Metric label="Change vs previous" value={weightDelta != null ? `${weightDelta > 0 ? "+" : ""}${pretty(weightDelta,1)}` : "—"} unit="kg" icon={weightDelta != null && weightDelta < 0 ? ArrowDownRight : ArrowUpRight}/><Metric label="Entries recorded" value={String(measurements.length)} icon={CalendarDays}/><Metric label="Last update" value={latest ? format(new Date(`${latest.measured_on}T00:00:00`), "dd MMM") : "—"} icon={Clock3}/></div>
    <Card><div className="card-heading"><div><h3>Weight history</h3><p>Recorded body weight over time</p></div></div>{chartData.length ? <div className="chart-wrap large"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="bodyFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#15966b" stopOpacity={0.2}/><stop offset="100%" stopColor="#15966b" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf1ee" vertical={false}/><XAxis dataKey="day" tick={{fill:"#87938b",fontSize:12}} axisLine={false} tickLine={false}/><YAxis domain={["dataMin - 1","dataMax + 1"]} tick={{fill:"#87938b",fontSize:12}} axisLine={false} tickLine={false}/><Tooltip formatter={(v: any) => [`${v} kg`,"Weight"]}/><Area dataKey="weight" type="monotone" stroke="#15966b" fill="url(#bodyFill)" strokeWidth={2.5}/></AreaChart></ResponsiveContainer></div> : <EmptyState icon={Scale} title="No weight history yet" text="Add your first measurement to see a progress chart."/>}</Card>
    <Card><div className="card-heading"><div><h3>Measurement history</h3><p>Body measurements in centimetres</p></div></div>{measurements.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Weight</th><th>Chest</th><th>Waist</th><th>Hips</th><th>Arm</th><th>Thigh</th></tr></thead><tbody>{[...measurements].reverse().map((m: BodyMeasurement) => <tr key={m.id}><td>{format(new Date(`${m.measured_on}T00:00:00`),"dd MMM yyyy")}</td><td>{m.weight_kg ?? "—"}</td><td>{m.chest_cm ?? "—"}</td><td>{m.waist_cm ?? "—"}</td><td>{m.hips_cm ?? "—"}</td><td>{m.arm_cm ?? "—"}</td><td>{m.thigh_cm ?? "—"}</td></tr>)}</tbody></table></div> : <EmptyState icon={Weight} title="No measurements recorded" text="Record weight and measurements to compare changes over time."/>}</Card>
  </div>;
}
function HabitsPage({ habits, todayHabit, setModal }: any) {
  return <div className="page-stack"><SectionTitle title="Habits & recovery" subtitle="Support your training with consistent daily habits." action={<button className="btn btn-primary" onClick={() => setModal("habit")}><Plus size={17}/> Log today</button>}/>
    <div className="metrics-grid compact"><Metric label="Water today" value={todayHabit ? pretty(todayHabit.water_ml / 1000,1) : "—"} unit="L" icon={Droplets}/><Metric label="Sleep" value={todayHabit?.sleep_hours ?? "—"} unit="hrs" icon={Clock3}/><Metric label="Steps" value={todayHabit?.steps ? pretty(todayHabit.steps) : "—"} icon={Footprints}/><Metric label="Days logged" value={String(habits.length)} icon={CalendarDays}/></div>
    <Card><div className="card-heading"><div><h3>Daily habit history</h3><p>Water, sleep and steps entries</p></div></div>{habits.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Water</th><th>Sleep</th><th>Steps</th><th>Notes</th></tr></thead><tbody>{habits.map((h: DailyHabit) => <tr key={h.id}><td>{format(new Date(`${h.tracked_on}T00:00:00`),"dd MMM yyyy")}</td><td>{pretty(h.water_ml)} ml</td><td>{h.sleep_hours ?? "—"} hrs</td><td>{h.steps ? pretty(h.steps) : "—"}</td><td>{h.notes || "—"}</td></tr>)}</tbody></table></div> : <EmptyState icon={HeartPulse} title="Start your habit history" text="Log your water, sleep and steps to spot patterns over time."/>}</Card>
    <div className="helper-banner"><ShieldCheck size={18}/><span>Use consistent units and log entries regularly. FitTrack stores your entries by date so you can review trends later.</span></div>
  </div>;
}

function AuthScreen({ mode, setMode, onSubmit, busy, error }: any) {
  return <div className="auth-page"><div className="auth-card"><div className="auth-brand"><div className="brand-mark"><Activity/></div><span>fittrack</span></div><span className="eyebrow">YOUR PERSONAL FITNESS SPACE</span><h1>{mode === "signin" ? "Welcome back." : "Start your journey."}</h1><p>Track your habits. Understand your progress. Keep moving forward.</p>
    <form onSubmit={onSubmit} className="auth-form"><label className="field">Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required/></label><label className="field">Password<input name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} placeholder="At least 8 characters" required/></label>{error && <div className="auth-error">{error}</div>}<button className="btn btn-primary btn-wide" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button></form>
    <div className="auth-switch">{mode === "signin" ? "New to FitTrack?" : "Already have an account?"} <button onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>{mode === "signin" ? "Create an account" : "Sign in"}</button></div><div className="auth-foot"><ShieldCheck size={14}/> Your personal fitness data is private and protected.</div></div></div>;
}
function SetupScreen({ error }: { error?: string | null }) {
  return <div className="setup-page"><div className="setup-card"><div className="auth-brand"><div className="brand-mark"><Activity/></div><span>fittrack</span></div><h1>One quick setup step.</h1><p>Connect your Supabase project to enable secure sign-in and cloud data storage.</p>{error && <div className="auth-error" role="alert" style={{ marginBottom: 18 }}><strong>Configuration problem:</strong> {error}</div>}<ol><li>Create a project at <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com</a>.</li><li>Run <code>supabase/schema.sql</code> in the SQL Editor.</li><li>Copy <code>.env.example</code> to <code>.env</code> and add your project URL and anon key.</li><li>Restart the dev server.</li></ol><div className="setup-note"><ShieldCheck size={18}/> Never put your Supabase service-role key in a frontend environment variable.</div></div></div>;
}
