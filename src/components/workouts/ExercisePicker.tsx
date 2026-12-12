import { useState } from "react";
import { Check, Plus } from "lucide-react";
import type { Exercise } from "../../types";
import { useData } from "../../hooks/useData";
import { useAction } from "../../hooks/useAction";
import { createExercise, type ExerciseInput } from "../../services/workouts";
import { Modal } from "../common/Modal";
import { Badge } from "../common/ui";
import { ExerciseFilterBar, useExerciseFilter } from "./ExerciseCatalogue";
import { ExerciseForm } from "./ExerciseForm";

/** Choose one or more exercises to add to a workout. */
export function ExercisePicker({ onPick, onClose, alreadyAdded }: { onPick: (ids: string[]) => void; onClose: () => void; alreadyAdded: Set<string> }) {
  const { exercises, refresh } = useData();
  const { run, busy } = useAction();
  const filter = useExerciseFilter(exercises);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const toggle = (e: Exercise) => setSelected(s => (s.includes(e.id) ? s.filter(x => x !== e.id) : [...s, e.id]));

  async function create(input: ExerciseInput) {
    let created: Exercise | null = null;
    const ok = await run(async () => { created = await createExercise(input); await refresh("exercises"); }, "Custom exercise added.");
    if (ok && created) { setSelected(s => [...s, (created as Exercise).id]); setCreating(false); }
  }

  if (creating) return <ExerciseForm existingNames={exercises.filter(e => e.user_id).map(e => e.name)} busy={busy} onClose={() => setCreating(false)} onSubmit={create}/>;

  return <Modal title="Add exercises" onClose={onClose} wide>
    <ExerciseFilterBar {...filter}/>
    <div className="picker-list" role="listbox" aria-multiselectable="true" aria-label="Exercises">
      {filter.filtered.map(e => {
        const on = selected.includes(e.id);
        return <button type="button" role="option" aria-selected={on} key={e.id} className={`picker-item ${on ? "selected" : ""}`} onClick={() => toggle(e)}>
          <span className="picker-check">{on && <Check size={14}/>}</span>
          <span className="picker-text"><strong>{e.name}</strong><small>{e.muscle_group} · {e.equipment}{alreadyAdded.has(e.id) ? " · already in workout" : ""}</small></span>
          {e.user_id && <Badge tone="amber">Custom</Badge>}
        </button>;
      })}
      {!filter.filtered.length && <p className="helper">No exercises match your search.</p>}
    </div>
    <div className="form-actions picker-actions">
      <button type="button" className="btn btn-ghost" onClick={() => setCreating(true)}><Plus size={15}/> New custom exercise</button>
      <span className="spacer"/>
      <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="btn btn-primary" disabled={!selected.length} onClick={() => onPick(selected)}>Add {selected.length || ""} exercise{selected.length === 1 ? "" : "s"}</button>
    </div>
  </Modal>;
}
