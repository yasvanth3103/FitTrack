import { useState, type FormEvent } from "react";
import { EQUIPMENT_TYPES, EXERCISE_CATEGORIES, MUSCLE_GROUPS, type Exercise } from "../../types";
import type { ExerciseInput } from "../../services/workouts";
import { FormValidator, type FieldErrors } from "../../utils/validation";
import { Field } from "../common/ui";
import { FormActions, Modal } from "../common/Modal";

export function ExerciseForm({ initial, existingNames, onSubmit, onClose, busy }: {
  initial?: Exercise; existingNames: string[]; onSubmit: (input: ExerciseInput) => Promise<void>; onClose: () => void; busy: boolean;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const input: ExerciseInput = {
      name: v.text("name", { label: "Exercise name", max: 80, required: true }),
      muscle_group: v.oneOf("muscle_group", "Muscle group", MUSCLE_GROUPS),
      equipment: v.oneOf("equipment", "Equipment", EQUIPMENT_TYPES),
      category: v.oneOf("category", "Category", EXERCISE_CATEGORIES),
      description: v.text("description", { label: "Description", max: 1000 }),
      instructions: v.text("instructions", { label: "Instructions", max: 2000 }),
    };
    const taken = existingNames.some(n => n.trim().toLowerCase() === input.name.trim().toLowerCase() && n.trim().toLowerCase() !== initial?.name.trim().toLowerCase());
    if (taken) v.fail("name", "You already have an exercise with this name.");
    setErrors(v.errors);
    if (v.ok) await onSubmit(input);
  }

  return <Modal title={initial ? "Edit exercise" : "Add custom exercise"} onClose={onClose}>
    <form onSubmit={submit} className="form-grid" noValidate>
      <Field label="Exercise name" error={errors.name} full><input name="name" defaultValue={initial?.name ?? ""} maxLength={80} placeholder="e.g. Cable Fly" required/></Field>
      <Field label="Muscle group" error={errors.muscle_group}><select name="muscle_group" defaultValue={initial?.muscle_group ?? "Chest"}>{MUSCLE_GROUPS.map(m => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Equipment" error={errors.equipment}><select name="equipment" defaultValue={initial?.equipment ?? "Dumbbell"}>{EQUIPMENT_TYPES.map(m => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Category" error={errors.category}><select name="category" defaultValue={initial?.category ?? "Isolation"}>{EXERCISE_CATEGORIES.map(m => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Description" error={errors.description} full><textarea name="description" rows={2} maxLength={1000} defaultValue={initial?.description ?? ""}/></Field>
      <Field label="Instructions (optional)" error={errors.instructions} full><textarea name="instructions" rows={3} maxLength={2000} defaultValue={initial?.instructions ?? ""}/></Field>
      <FormActions onCancel={onClose} busy={busy} label={initial ? "Save exercise" : "Add exercise"}/>
    </form>
  </Modal>;
}
