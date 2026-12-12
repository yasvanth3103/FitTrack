import { useMemo, useState } from "react";
import { ChevronRight, Clock3, Dumbbell, Plus, Play, SearchX } from "lucide-react";
import type { PageKey } from "../hooks/useRoute";
import { useData } from "../hooks/useData";
import { useAction } from "../hooks/useAction";
import { createWorkout } from "../services/workouts";
import { pretty, showDate } from "../utils/format";
import { validSetCount, workoutTitle, workoutVolume } from "../utils/workoutStats";
import { Badge, Card, EmptyState, SectionTitle, Tabs } from "../components/common/ui";
import { WorkoutForm } from "../components/workouts/WorkoutForm";
import { WorkoutEditor } from "../components/workouts/WorkoutEditor";
import { WorkoutAnalytics } from "../components/workouts/WorkoutAnalytics";
import { ExerciseCatalogue } from "../components/workouts/ExerciseCatalogue";

type Tab = "history" | "analytics" | "exercises";

export function WorkoutsPage({ workoutId, navigate }: { workoutId?: string; navigate: (p: PageKey, id?: string) => void }) {
  const { workouts, exercises, refresh } = useData();
  const { run, busy } = useAction();
  const [tab, setTab] = useState<Tab>("history");
  const [creating, setCreating] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState<"all" | "completed" | "in_progress">("all");

  const exerciseById = useMemo(() => new Map(exercises.map(e => [e.id, e])), [exercises]);
  const filtered = workouts.filter(w => (!from || w.performed_on >= from) && (!to || w.performed_on <= to) && (status === "all" || w.status === status));
  const inProgress = workouts.filter(w => w.status === "in_progress");

  if (workoutId) {
    const workout = workouts.find(w => w.id === workoutId);
    if (!workout) return <Card><EmptyState icon={SearchX} title="Workout not found" text="It may have been deleted."
      action={<button className="btn btn-primary" onClick={() => navigate("workouts")}>Back to workouts</button>}/></Card>;
    return <WorkoutEditor workout={workout} onBack={() => navigate("workouts")}/>;
  }

  return <div className="page-stack">
    <SectionTitle title="Workouts" subtitle="Log exercises set by set, track records and watch your training grow."
      action={<button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={17}/> New workout</button>}/>

    {inProgress.length > 0 && <div className="resume-banner">
      <Play size={18}/>
      <span><strong>{inProgress.length === 1 ? "You have an unfinished workout" : `You have ${inProgress.length} unfinished workouts`}</strong>
        <small>{workoutTitle(inProgress[0])} · {showDate(inProgress[0].performed_on, "dd MMM")}</small></span>
      <button className="btn btn-primary btn-sm" onClick={() => navigate("workouts", inProgress[0].id)}>Resume</button>
    </div>}

    <Tabs label="Workout sections" value={tab} onChange={setTab} tabs={[{ key: "history", label: "History" }, { key: "analytics", label: "Analytics & records" }, { key: "exercises", label: "Exercises" }]}/>

    {tab === "history" && <Card title="Workout history" subtitle={`${filtered.length} of ${workouts.length} workouts`}>
      <div className="filter-bar">
        <label className="inline-field">From<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)}/></label>
        <label className="inline-field">To<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)}/></label>
        <select value={status} onChange={e => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
          <option value="all">All statuses</option><option value="completed">Completed</option><option value="in_progress">In progress</option>
        </select>
        {(from || to || status !== "all") && <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(""); setTo(""); setStatus("all"); }}>Clear filters</button>}
      </div>
      {filtered.length ? <ul className="workout-list">
        {filtered.map(w => {
          const names = w.exercises.map(e => exerciseById.get(e.exercise_id)?.name).filter(Boolean);
          return <li key={w.id}><button className="workout-row" onClick={() => navigate("workouts", w.id)}>
            <span className="workout-date"><strong>{showDate(w.performed_on, "dd")}</strong><small>{showDate(w.performed_on, "MMM")}</small></span>
            <span className="workout-info">
              <strong>{workoutTitle(w)} <Badge tone={w.status === "completed" ? "green" : "amber"}>{w.status === "completed" ? "Completed" : "In progress"}</Badge></strong>
              <small>{w.workout_type}{w.duration_minutes ? <> · <Clock3 size={11}/> {w.duration_minutes} min</> : null} · {w.exercises.length} exercise{w.exercises.length === 1 ? "" : "s"} · {validSetCount(w)} set{validSetCount(w) === 1 ? "" : "s"} · {pretty(workoutVolume(w))} kg</small>
              {names.length > 0 && <small className="workout-ex-names">{names.slice(0, 4).join(", ")}{names.length > 4 ? ` +${names.length - 4}` : ""}</small>}
            </span>
            <ChevronRight size={18}/>
          </button></li>;
        })}
      </ul> : workouts.length
        ? <EmptyState icon={SearchX} title="No workouts in this range" text="Adjust or clear the filters."/>
        : <EmptyState icon={Dumbbell} title="No workouts logged yet" text="Start your first workout and add exercises and sets as you train."
            action={<button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16}/> New workout</button>}/>}
    </Card>}
    {tab === "analytics" && <WorkoutAnalytics/>}
    {tab === "exercises" && <ExerciseCatalogue/>}

    {creating && <WorkoutForm busy={busy} onClose={() => setCreating(false)} onSubmit={async input => {
      let id = "";
      const ok = await run(async () => { id = (await createWorkout(input)).id; }, "Workout created — add your exercises.");
      if (ok) { setCreating(false); await refresh("workouts"); navigate("workouts", id); }
    }}/>}
  </div>;
}
