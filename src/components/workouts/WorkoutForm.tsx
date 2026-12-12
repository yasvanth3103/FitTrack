import { useState, type FormEvent } from "react";
import { WORKOUT_TYPES, type WorkoutSession } from "../../types";
import type { WorkoutDetailsInput } from "../../services/workouts";
import { isoDate } from "../../utils/format";
import { FormValidator, type FieldErrors } from "../../utils/validation";
import { Field } from "../common/ui";
import { FormActions, Modal } from "../common/Modal";

export function WorkoutForm({ initial, onSubmit, onClose, busy }: {
  initial?: WorkoutSession; onSubmit: (input: WorkoutDetailsInput) => Promise<void>; onClose: () => void; busy: boolean;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const input: WorkoutDetailsInput = {
      name: v.text("name", { label: "Workout name", max: 80, required: true }),
      workout_type: v.oneOf("workout_type", "Workout type", WORKOUT_TYPES),
      performed_on: v.date("performed_on", "Date", { notFuture: true }),
      duration_minutes: v.number("duration_minutes", { label: "Duration", min: 1, max: 1440, integer: true }),
      notes: v.text("notes", { label: "Notes", max: 2000 }),
    };
    setErrors(v.errors);
    if (v.ok) await onSubmit(input);
  }

  return <Modal title={initial ? "Edit workout details" : "Start a new workout"} onClose={onClose}>
    <form onSubmit={submit} className="form-grid" noValidate>
      <Field label="Workout name" error={errors.name} full><input name="name" defaultValue={initial?.name ?? ""} placeholder="e.g. Chest Day" maxLength={80} required/></Field>
      <Field label="Workout type" error={errors.workout_type}>
        <select name="workout_type" defaultValue={initial?.workout_type ?? "Push"}>{WORKOUT_TYPES.map(t => <option key={t}>{t}</option>)}</select>
      </Field>
      <Field label="Date" error={errors.performed_on}><input name="performed_on" type="date" max={isoDate()} defaultValue={initial?.performed_on ?? isoDate()} required/></Field>
      <Field label="Duration (minutes)" error={errors.duration_minutes} hint="Optional — you can add it when you finish.">
        <input name="duration_minutes" type="number" min={1} max={1440} step={1} inputMode="numeric" defaultValue={initial?.duration_minutes ?? ""} placeholder="60"/>
      </Field>
      <Field label="Notes" error={errors.notes} full><textarea name="notes" rows={3} maxLength={2000} defaultValue={initial?.notes ?? ""} placeholder="How did the session go?"/></Field>
      <FormActions onCancel={onClose} busy={busy} label={initial ? "Save details" : "Create workout"}/>
    </form>
  </Modal>;
}
