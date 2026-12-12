import { useMemo, useState } from "react";
import { Dumbbell, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { MUSCLE_GROUPS, type Exercise } from "../../types";
import { useData } from "../../hooks/useData";
import { useAction } from "../../hooks/useAction";
import { createExercise, deleteExercise, updateExercise, type ExerciseInput } from "../../services/workouts";
import { Badge, Card, EmptyState } from "../common/ui";
import { ConfirmDialog } from "../common/Modal";
import { ExerciseForm } from "./ExerciseForm";

export function useExerciseFilter(exercises: Exercise[]) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const filtered = useMemo(() => exercises.filter(e =>
    (group === "All" || e.muscle_group === group) && e.name.toLowerCase().includes(query.trim().toLowerCase())), [exercises, query, group]);
  return { query, setQuery, group, setGroup, filtered };
}

export function ExerciseFilterBar({ query, setQuery, group, setGroup }: Pick<ReturnType<typeof useExerciseFilter>, "query" | "setQuery" | "group" | "setGroup">) {
  return <div className="filter-bar">
    <label className="search-input"><Search size={15}/><span className="sr-only">Search exercises</span>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search exercises" aria-label="Search exercises"/></label>
    <select value={group} onChange={e => setGroup(e.target.value)} aria-label="Filter by muscle group">
      <option>All</option>{MUSCLE_GROUPS.map(g => <option key={g}>{g}</option>)}
    </select>
  </div>;
}

export function ExerciseCatalogue() {
  const { exercises, refresh } = useData();
  const { run, busy } = useAction();
  const filter = useExerciseFilter(exercises);
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);
  const [deleting, setDeleting] = useState<Exercise | null>(null);
  const customNames = exercises.filter(e => e.user_id).map(e => e.name);

  async function save(input: ExerciseInput) {
    const ok = await run(async () => {
      if (editing && editing !== "new") await updateExercise(editing.id, input);
      else await createExercise(input);
      await refresh("exercises");
    }, editing === "new" ? "Custom exercise added." : "Exercise updated.");
    if (ok) setEditing(null);
  }

  return <Card title="Exercise catalogue" subtitle={`${exercises.length} exercises · built-in and your own`}
    action={<button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16}/> Custom exercise</button>}>
    <ExerciseFilterBar {...filter}/>
    {filter.filtered.length ? <div className="exercise-grid">
      {filter.filtered.map(e => <article className="exercise-card" key={e.id}>
        <div className="exercise-card-head">
          <strong>{e.name}</strong>
          {e.user_id ? <div className="row-actions">
            <button className="icon-button" onClick={() => setEditing(e)} aria-label={`Edit ${e.name}`}><Pencil size={15}/></button>
            <button className="icon-button danger" onClick={() => setDeleting(e)} aria-label={`Delete ${e.name}`}><Trash2 size={15}/></button>
          </div> : <Badge>Built-in</Badge>}
        </div>
        <div className="tag-row"><Badge tone="green">{e.muscle_group}</Badge><Badge>{e.equipment}</Badge><Badge tone="blue">{e.category}</Badge></div>
        {e.description && <p>{e.description}</p>}
        {e.instructions && <details><summary>How to perform</summary><p>{e.instructions}</p></details>}
      </article>)}
    </div> : <EmptyState icon={Dumbbell} title="No exercises match" text="Try a different search or muscle group, or add your own exercise."/>}
    {editing && <ExerciseForm initial={editing === "new" ? undefined : editing} existingNames={customNames} busy={busy} onClose={() => setEditing(null)} onSubmit={save}/>}
    {deleting && <ConfirmDialog title="Delete exercise?" message={<p>Delete <strong>{deleting.name}</strong>? Exercises already used in a workout can't be deleted, so your history stays intact.</p>}
      onCancel={() => setDeleting(null)}
      onConfirm={async () => { if (await run(async () => { await deleteExercise(deleting.id); await refresh("exercises"); }, "Exercise deleted.")) setDeleting(null); }}/>}
  </Card>;
}
