import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, CheckCircle2, Clock3, Copy, Dumbbell, Pencil, Plus, RotateCcw, Save, Trash2, Trophy, X } from "lucide-react";
import { differenceInMinutes } from "date-fns";
import type { WorkoutSession } from "../../types";
import { useData } from "../../hooks/useData";
import { useAction } from "../../hooks/useAction";
import { deleteWorkout, saveWorkoutExercises, setWorkoutStatus, updateWorkoutDetails } from "../../services/workouts";
import { isoDate, pretty, showDate } from "../../utils/format";
import { isValidSet, personalRecords, workoutTitle, workoutVolume } from "../../utils/workoutStats";
import { Badge, Card, EmptyState, Field } from "../common/ui";
import { ConfirmDialog, Modal } from "../common/Modal";
import { ExercisePicker } from "./ExercisePicker";
import { WorkoutForm } from "./WorkoutForm";

type DraftSet = { key: number; weight: string; reps: string; completed: boolean };
type DraftExercise = { key: number; exercise_id: string; notes: string; sets: DraftSet[] };

let keySeq = 1;
const nextKey = () => keySeq++;

function toDraft(w: WorkoutSession): DraftExercise[] {
  return w.exercises.map(e => ({
    key: nextKey(), exercise_id: e.exercise_id, notes: e.notes ?? "",
    sets: e.sets.map(s => ({ key: nextKey(), weight: String(s.weight_kg), reps: String(s.reps), completed: s.completed })),
  }));
}

function serialize(d: DraftExercise[]) {
  return JSON.stringify(d.map(e => [e.exercise_id, e.notes.trim(), e.sets.map(s => [s.weight.trim(), s.reps.trim(), s.completed])]));
}

/** Returns an error message for a set, or null when valid. Empty rows are flagged too. */
export function setError(s: { weight: string; reps: string }): string | null {
  const w = Number(s.weight), r = Number(s.reps);
  if (s.weight.trim() === "" || !Number.isFinite(w) || w < 0 || w > 1000) return "Weight must be 0–1000 kg";
  if (s.reps.trim() === "" || !Number.isInteger(r) || r < 0 || r > 1000) return "Reps must be a whole number 0–1000";
  return null;
}

export function WorkoutEditor({ workout, onBack }: { workout: WorkoutSession; onBack: () => void }) {
  const { workouts, exercises, refresh } = useData();
  const { run, busy } = useAction();
  const [draft, setDraft] = useState<DraftExercise[]>(() => toDraft(workout));
  const [saved, setSaved] = useState(() => serialize(toDraft(workout)));
  const [picking, setPicking] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "delete" } | { kind: "removeExercise"; key: number }>(null);
  const [finishing, setFinishing] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const exerciseById = useMemo(() => new Map(exercises.map(e => [e.id, e])), [exercises]);

  // Re-sync when the stored workout changes (e.g. after save + refresh).
  const lastSynced = useRef(workout);
  useEffect(() => {
    if (lastSynced.current === workout) return;
    lastSynced.current = workout;
    const d = toDraft(workout);
    setDraft(d); setSaved(serialize(d));
  }, [workout]);

  const dirty = serialize(draft) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Records from OTHER workouts, so the editor can flag new PRs live.
  const priorRecords = useMemo(() => personalRecords(workouts.filter(w => w.id !== workout.id)), [workouts, workout.id]);

  const invalidCount = draft.reduce((n, e) => n + e.sets.filter(s => setError(s)).length, 0);
  const liveVolume = draft.reduce((sum, e) => sum + e.sets.reduce((s, x) => {
    const set = { weight_kg: Number(x.weight), reps: Number(x.reps), completed: x.completed, set_number: 0 };
    return s + (isValidSet(set) ? set.weight_kg * set.reps : 0);
  }, 0), 0);

  const update = (key: number, fn: (e: DraftExercise) => DraftExercise) => setDraft(d => d.map(e => (e.key === key ? fn(e) : e)));
  const updateSet = (exKey: number, setKey: number, patch: Partial<DraftSet>) =>
    update(exKey, e => ({ ...e, sets: e.sets.map(s => (s.key === setKey ? { ...s, ...patch } : s)) }));

  function addSet(exKey: number) {
    update(exKey, e => {
      const last = e.sets.at(-1);
      const prior = priorRecords.get(e.exercise_id)?.lastPerformance;
      const base = last ? { weight: last.weight, reps: last.reps } : prior ? { weight: String(prior.topWeight), reps: String(prior.topReps) } : { weight: "", reps: "" };
      return { ...e, sets: [...e.sets, { key: nextKey(), ...base, completed: false }] };
    });
  }

  function addExercises(ids: string[]) {
    setDraft(d => [...d, ...ids.map(id => {
      const prior = priorRecords.get(id)?.lastPerformance;
      return { key: nextKey(), exercise_id: id, notes: "", sets: [{ key: nextKey(), weight: prior ? String(prior.topWeight) : "", reps: prior ? String(prior.topReps) : "", completed: false }] };
    })]);
    setPicking(false);
  }

  function move(key: number, dir: -1 | 1) {
    setDraft(d => {
      const i = d.findIndex(e => e.key === key), j = i + dir;
      if (i < 0 || j < 0 || j >= d.length) return d;
      const copy = [...d]; [copy[i], copy[j]] = [copy[j], copy[i]]; return copy;
    });
  }

  async function persist(message?: string): Promise<boolean> {
    if (invalidCount) { setShowErrors(true); return false; }
    return run(async () => {
      await saveWorkoutExercises(workout.id, draft.map(e => ({
        exercise_id: e.exercise_id, notes: e.notes.trim() || null,
        sets: e.sets.map((s, i) => ({ set_number: i + 1, weight_kg: Number(s.weight), reps: Number(s.reps), completed: s.completed })),
      })));
      setSaved(serialize(draft));
      await refresh("workouts");
    }, message);
  }

  async function finish(duration: number | null) {
    if (!(await persist())) return;
    const ok = await run(async () => { await setWorkoutStatus(workout.id, "completed", duration); await refresh("workouts"); }, "Workout completed. Great work!");
    if (ok) setFinishing(false);
  }

  const completed = workout.status === "completed";
  const savedVolume = workoutVolume(workout);

  return <div className="page-stack">
    <div className="editor-top">
      <button className="btn btn-ghost" onClick={() => { if (!dirty || window.confirm("You have unsaved changes. Leave without saving?")) onBack(); }}><ArrowLeft size={16}/> All workouts</button>
      <div className="editor-actions">
        <button className="btn btn-ghost" onClick={() => setEditingDetails(true)}><Pencil size={15}/> Details</button>
        <button className="btn btn-ghost danger-text" onClick={() => setConfirm({ kind: "delete" })}><Trash2 size={15}/> Delete</button>
      </div>
    </div>

    <Card className="workout-hero">
      <div className="workout-hero-main">
        <div>
          <div className="tag-row"><Badge tone={completed ? "green" : "amber"}>{completed ? "Completed" : "In progress"}</Badge><Badge>{workout.workout_type}</Badge></div>
          <h2>{workoutTitle(workout)}</h2>
          <p className="muted-line"><CalendarDays size={14}/> {showDate(workout.performed_on, "EEEE, dd MMM yyyy")}{workout.duration_minutes ? <><Clock3 size={14}/> {workout.duration_minutes} min</> : null}</p>
          {workout.notes && <p className="workout-notes">{workout.notes}</p>}
        </div>
        <div className="hero-stats">
          <div><strong>{draft.length}</strong><span>exercises</span></div>
          <div><strong>{draft.reduce((n, e) => n + e.sets.length, 0)}</strong><span>sets</span></div>
          <div><strong>{pretty(dirty ? liveVolume : savedVolume)}</strong><span>kg volume</span></div>
        </div>
      </div>
    </Card>

    {draft.length === 0 && <Card><EmptyState icon={Dumbbell} title="No exercises yet" text="Add exercises from the catalogue, then log each set's weight and reps."
      action={<button className="btn btn-primary" onClick={() => setPicking(true)}><Plus size={16}/> Add exercises</button>}/></Card>}

    {draft.map((e, idx) => {
      const ex = exerciseById.get(e.exercise_id);
      const prior = priorRecords.get(e.exercise_id);
      const bestHere = Math.max(0, ...e.sets.filter(s => s.completed && !setError(s) && Number(s.reps) > 0).map(s => Number(s.weight)));
      const isPr = !!prior?.maxWeight && bestHere > prior.maxWeight.value;
      return <Card key={e.key} className="exercise-block">
        <div className="exercise-head">
          <div>
            <h3>{ex?.name ?? "Unknown exercise"} {isPr && <Badge tone="amber"><Trophy size={12}/> New PR</Badge>}</h3>
            <p>{ex ? `${ex.muscle_group} · ${ex.equipment}` : ""}{prior?.maxWeight ? ` · Best ${pretty(prior.maxWeight.value, 1)} kg × ${prior.maxWeight.reps}` : " · First time logging"}
              {prior?.lastPerformance ? ` · Last ${pretty(prior.lastPerformance.topWeight, 1)} kg × ${prior.lastPerformance.topReps}` : ""}</p>
          </div>
          <div className="row-actions">
            <button className="icon-button" onClick={() => move(e.key, -1)} disabled={idx === 0} aria-label="Move exercise up"><ArrowUp size={15}/></button>
            <button className="icon-button" onClick={() => move(e.key, 1)} disabled={idx === draft.length - 1} aria-label="Move exercise down"><ArrowDown size={15}/></button>
            <button className="icon-button danger" onClick={() => (e.sets.length ? setConfirm({ kind: "removeExercise", key: e.key }) : setDraft(d => d.filter(x => x.key !== e.key)))} aria-label={`Remove ${ex?.name ?? "exercise"}`}><X size={16}/></button>
          </div>
        </div>
        <div className="sets-table" role="table" aria-label={`${ex?.name ?? "Exercise"} sets`}>
          <div className="sets-row sets-header" role="row"><span role="columnheader">Set</span><span role="columnheader">Weight (kg)</span><span role="columnheader">Reps</span><span role="columnheader">Done</span><span role="columnheader"><span className="sr-only">Actions</span></span></div>
          {e.sets.map((s, i) => {
            const err = showErrors ? setError(s) : null;
            return <div className={`sets-row ${s.completed ? "done" : ""} ${err ? "invalid" : ""}`} role="row" key={s.key}>
              <span className="set-no" role="cell">{i + 1}</span>
              <span role="cell"><input type="number" inputMode="decimal" min={0} max={1000} step={0.5} value={s.weight} aria-label={`Set ${i + 1} weight in kg`} aria-invalid={!!err}
                onChange={ev => updateSet(e.key, s.key, { weight: ev.target.value })}/></span>
              <span role="cell"><input type="number" inputMode="numeric" min={0} max={1000} step={1} value={s.reps} aria-label={`Set ${i + 1} reps`} aria-invalid={!!err}
                onChange={ev => updateSet(e.key, s.key, { reps: ev.target.value })}/></span>
              <span role="cell"><button type="button" className={`check-toggle ${s.completed ? "on" : ""}`} aria-pressed={s.completed} aria-label={`Mark set ${i + 1} ${s.completed ? "not done" : "done"}`}
                onClick={() => updateSet(e.key, s.key, { completed: !s.completed })}><CheckCircle2 size={18}/></button></span>
              <span role="cell" className="set-actions">
                <button type="button" className="icon-button" aria-label={`Duplicate set ${i + 1}`} onClick={() => update(e.key, x => ({ ...x, sets: [...x.sets.slice(0, i + 1), { ...s, key: nextKey(), completed: false }, ...x.sets.slice(i + 1)] }))}><Copy size={14}/></button>
                <button type="button" className="icon-button danger" aria-label={`Delete set ${i + 1}`} onClick={() => update(e.key, x => ({ ...x, sets: x.sets.filter(y => y.key !== s.key) }))}><Trash2 size={14}/></button>
              </span>
              {err && <small className="field-error set-error" role="alert">{err}</small>}
            </div>;
          })}
        </div>
        <div className="exercise-foot">
          <button className="btn btn-ghost btn-sm" onClick={() => addSet(e.key)}><Plus size={14}/> Add set</button>
          <input className="exercise-notes" value={e.notes} maxLength={1000} placeholder="Exercise notes (optional)" aria-label="Exercise notes" onChange={ev => update(e.key, x => ({ ...x, notes: ev.target.value }))}/>
        </div>
      </Card>;
    })}

    {draft.length > 0 && <button className="btn btn-ghost add-exercise" onClick={() => setPicking(true)}><Plus size={16}/> Add exercise</button>}

    <div className="sticky-actions">
      <span className="save-state">{invalidCount && showErrors ? `${invalidCount} set${invalidCount > 1 ? "s" : ""} need fixing` : dirty ? "Unsaved changes" : "All changes saved"}</span>
      <button className="btn btn-ghost" disabled={busy || !dirty} onClick={() => void persist("Workout progress saved.")}><Save size={15}/> Save progress</button>
      {completed
        ? <button className="btn btn-ghost" disabled={busy} onClick={() => void run(async () => { await setWorkoutStatus(workout.id, "in_progress"); await refresh("workouts"); }, "Workout reopened.")}><RotateCcw size={15}/> Reopen</button>
        : <button className="btn btn-primary" disabled={busy || draft.length === 0} onClick={() => { if (invalidCount) setShowErrors(true); else setFinishing(true); }}><CheckCircle2 size={15}/> Finish workout</button>}
    </div>

    {picking && <ExercisePicker alreadyAdded={new Set(draft.map(d => d.exercise_id))} onClose={() => setPicking(false)} onPick={addExercises}/>}
    {editingDetails && <WorkoutForm initial={workout} busy={busy} onClose={() => setEditingDetails(false)}
      onSubmit={async input => { if (await run(async () => { await updateWorkoutDetails(workout.id, input); await refresh("workouts"); }, "Workout details saved.")) setEditingDetails(false); }}/>}
    {finishing && <FinishDialog workout={workout} busy={busy} unfinishedSets={draft.reduce((n, e) => n + e.sets.filter(s => !s.completed).length, 0)} onCancel={() => setFinishing(false)} onFinish={finish}/>}
    {confirm?.kind === "delete" && <ConfirmDialog title="Delete workout?" message={<p>This permanently deletes <strong>{workoutTitle(workout)}</strong> and all its exercises and sets.</p>}
      onCancel={() => setConfirm(null)}
      onConfirm={async () => { if (await run(async () => { await deleteWorkout(workout.id); await refresh("workouts"); }, "Workout deleted.")) { setConfirm(null); setSaved(serialize(draft)); onBack(); } }}/>}
    {confirm?.kind === "removeExercise" && <ConfirmDialog title="Remove exercise?" confirmLabel="Remove" message={<p>Remove this exercise and its sets from the workout? The change is saved when you press Save progress.</p>}
      onCancel={() => setConfirm(null)} onConfirm={() => { setDraft(d => d.filter(x => x.key !== confirm.key)); setConfirm(null); }}/>}
  </div>;
}

function FinishDialog({ workout, busy, unfinishedSets, onCancel, onFinish }: {
  workout: WorkoutSession; busy: boolean; unfinishedSets: number; onCancel: () => void; onFinish: (duration: number | null) => void;
}) {
  const suggested = workout.duration_minutes ?? (workout.performed_on === isoDate()
    ? Math.min(600, Math.max(1, differenceInMinutes(new Date(), new Date(workout.created_at)))) : null);
  const [value, setValue] = useState(suggested ? String(suggested) : "");
  const n = Number(value);
  const error = value.trim() && (!Number.isInteger(n) || n < 1 || n > 1440) ? "Duration must be a whole number between 1 and 1440." : "";
  return <Modal title="Finish workout" onClose={onCancel}>
    <form className="form-grid" onSubmit={e => { e.preventDefault(); if (!error) onFinish(value.trim() ? n : null); }}>
      {unfinishedSets > 0 && <p className="helper full warn-text">{unfinishedSets} set{unfinishedSets > 1 ? "s are" : " is"} not marked done. Unfinished sets are saved but don't count towards volume or personal records.</p>}
      <Field label="Duration (minutes)" error={error} full hint="Optional"><input type="number" min={1} max={1440} value={value} onChange={e => setValue(e.target.value)}/></Field>
      <div className="form-actions full">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={busy || !!error}>{busy ? "Saving…" : "Complete workout"}</button>
      </div>
    </form>
  </Modal>;
}
