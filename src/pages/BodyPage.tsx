import { useMemo, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarDays, Gauge, Minus, Pencil, Plus, Ruler, Scale, Trash2, Weight } from "lucide-react";
import type { BodyMeasurement } from "../types";
import { useData } from "../hooks/useData";
import { useAction } from "../hooks/useAction";
import { deleteMeasurement, updateMeasurement, upsertMeasurement, type MeasurementInput } from "../services/fitness";
import { isoDate, pretty, showDate, signed } from "../utils/format";
import { bmi, bmiCategory, compareMeasurements, latestValue, MEASUREMENT_FIELDS, sortMeasurements } from "../utils/metrics";
import { FormValidator, type FieldErrors } from "../utils/validation";
import { Card, EmptyState, Field, Metric, SectionTitle, Tabs } from "../components/common/ui";
import { ConfirmDialog, FormActions, Modal } from "../components/common/Modal";
import { TrendChart } from "../components/common/Charts";
import { PhotoGallery } from "../components/progress/PhotoGallery";

const LIMITS: Record<string, [number, number]> = {
  weight_kg: [20, 500], height_cm: [50, 272], chest_cm: [20, 250], waist_cm: [20, 250], hips_cm: [20, 250],
  arm_cm: [5, 100], thigh_cm: [10, 150], neck_cm: [10, 100], body_fat_pct: [2, 75],
};

export function MeasurementForm({ initial, onClose }: { initial?: BodyMeasurement; onClose: () => void }) {
  const { measurements, refresh } = useData();
  const { run, busy } = useAction();
  const [errors, setErrors] = useState<FieldErrors>({});
  const lastHeight = latestValue(measurements, "height_cm");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const input = { measured_on: v.date("measured_on", "Date", { notFuture: true }), notes: v.text("notes", { label: "Notes", max: 2000 }) } as MeasurementInput;
    for (const f of MEASUREMENT_FIELDS) {
      const [min, max] = LIMITS[f.key];
      input[f.key] = v.number(f.key, { label: f.label, min, max });
    }
    if (MEASUREMENT_FIELDS.every(f => input[f.key] == null)) v.fail("weight_kg", "Enter at least one measurement.");
    const clash = measurements.find(m => m.measured_on === input.measured_on && m.id !== initial?.id);
    if (initial && clash) v.fail("measured_on", "Another entry already exists for this date.");
    setErrors(v.errors);
    if (!v.ok) return;
    const ok = await run(async () => {
      if (initial) await updateMeasurement(initial.id, input);
      else await upsertMeasurement(input);
      await refresh("measurements");
    }, initial ? "Measurement updated." : clash ? "Measurement for this date updated." : "Measurement saved.");
    if (ok) onClose();
  }

  return <Modal title={initial ? "Edit measurement" : "Log body measurements"} onClose={onClose}>
    <form className="form-grid" onSubmit={submit} noValidate>
      <Field label="Date" error={errors.measured_on}><input type="date" name="measured_on" max={isoDate()} defaultValue={initial?.measured_on ?? isoDate()} required/></Field>
      {MEASUREMENT_FIELDS.map(f => <Field key={f.key} label={`${f.label} (${f.unit})`} error={errors[f.key]}
        hint={f.key === "height_cm" && !initial && lastHeight ? `Last recorded: ${lastHeight} cm` : f.key === "body_fat_pct" ? "Optional" : undefined}>
        <input type="number" name={f.key} step="0.1" min={LIMITS[f.key][0]} max={LIMITS[f.key][1]} inputMode="decimal" defaultValue={initial?.[f.key] ?? ""}/>
      </Field>)}
      <Field label="Notes" error={errors.notes} full><textarea name="notes" rows={2} maxLength={2000} defaultValue={initial?.notes ?? ""} placeholder="Optional notes"/></Field>
      <p className="helper full">Leave any field blank if you didn't measure it. One entry per date — saving a new entry for an existing date updates that entry.</p>
      <FormActions onCancel={onClose} busy={busy} label={initial ? "Save changes" : "Save measurement"}/>
    </form>
  </Modal>;
}

export function BodyPage() {
  const { measurements, profile, refresh } = useData();
  const { run } = useAction();
  const [tab, setTab] = useState<"measurements" | "photos">("measurements");
  const [editing, setEditing] = useState<BodyMeasurement | "new" | null>(null);
  const [deleting, setDeleting] = useState<BodyMeasurement | null>(null);

  const sorted = useMemo(() => sortMeasurements(measurements), [measurements]);
  const comparison = useMemo(() => compareMeasurements(measurements), [measurements]);
  const weights = sorted.filter(m => m.weight_kg != null);
  const chart = weights.map(m => ({ label: showDate(m.measured_on, "dd MMM"), weight: m.weight_kg }));
  const current = weights.at(-1)?.weight_kg ?? null;
  const start = weights[0]?.weight_kg ?? null;
  const height = latestValue(measurements, "height_cm");
  const bmiValue = bmi(current, height);
  const latest = sorted.at(-1);

  return <div className="page-stack">
    <SectionTitle title="Body progress" subtitle="Your measurements tell a bigger story than the scale alone."
      action={<button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={17}/> Add measurement</button>}/>
    <Tabs label="Body progress sections" value={tab} onChange={setTab} tabs={[{ key: "measurements", label: "Measurements" }, { key: "photos", label: "Progress photos" }]}/>

    {tab === "photos" ? <PhotoGallery/> : <>
      <div className="metrics-grid">
        <Metric label="Current weight" value={current != null ? pretty(current, 1) : "—"} unit="kg" icon={Scale} note={start != null && current != null && weights.length > 1 ? `${signed(current - start)} kg since ${showDate(weights[0].measured_on, "dd MMM")}` : "Log weight to track change"}/>
        <Metric label="Starting weight" value={start != null ? pretty(start, 1) : "—"} unit="kg" icon={Weight} note={weights[0] ? showDate(weights[0].measured_on) : undefined}/>
        <Metric label="BMI" value={bmiValue != null ? pretty(bmiValue, 1) : "—"} icon={Gauge} note={bmiValue != null ? bmiCategory(bmiValue) : height ? "Add your weight" : "Add your height to calculate"}/>
        <Metric label="Last update" value={latest ? showDate(latest.measured_on, "dd MMM") : "—"} icon={CalendarDays} note={`${measurements.length} entr${measurements.length === 1 ? "y" : "ies"} recorded`}/>
      </div>

      <div className="content-grid">
        <Card title="Weight history" subtitle="All recorded body weight">
          {chart.length >= 2 ? <TrendChart data={chart} x="label" y="weight" unit="kg" name="Weight" height={280} target={profile?.goal_weight_kg}/>
            : <EmptyState icon={Scale} title={chart.length ? "One weight entry so far" : "No weight history yet"} text="Add at least two weight entries to see your progression."/>}
        </Card>
        <Card title="Latest vs previous" subtitle="Change between your two most recent entries for each measurement">
          {comparison.some(c => c.current !== null) ? <ul className="compare-list">
            {comparison.filter(c => c.current !== null).map(c => <li key={c.key}>
              <span>{c.label}</span>
              <strong>{pretty(c.current!, 1)} {c.unit}</strong>
              <span className={`delta ${c.change == null || c.change === 0 ? "" : c.change < 0 ? "down" : "up"}`}>
                {c.change == null ? <><Minus size={12}/> first entry</> : c.change === 0 ? <><Minus size={12}/> no change</> : <>{c.change < 0 ? <ArrowDownRight size={13}/> : <ArrowUpRight size={13}/>}{signed(c.change)} {c.unit}</>}
              </span>
            </li>)}
          </ul> : <EmptyState icon={Ruler} title="Nothing to compare yet" text="Measurements appear here as soon as you record them."/>}
        </Card>
      </div>

      <Card title="Measurement history" subtitle="Newest first · weights in kg, measurements in cm">
        {sorted.length ? <div className="table-wrap"><table>
          <thead><tr><th>Date</th>{MEASUREMENT_FIELDS.map(f => <th key={f.key}>{f.label}</th>)}<th>Notes</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{[...sorted].reverse().map(m => <tr key={m.id}>
            <td>{showDate(m.measured_on)}</td>
            {MEASUREMENT_FIELDS.map(f => <td key={f.key}>{m[f.key] ?? "—"}</td>)}
            <td className="cell-notes">{m.notes || "—"}</td>
            <td><div className="row-actions">
              <button className="icon-button" onClick={() => setEditing(m)} aria-label={`Edit measurement from ${showDate(m.measured_on)}`}><Pencil size={15}/></button>
              <button className="icon-button danger" onClick={() => setDeleting(m)} aria-label={`Delete measurement from ${showDate(m.measured_on)}`}><Trash2 size={15}/></button>
            </div></td>
          </tr>)}</tbody>
        </table></div> : <EmptyState icon={Weight} title="No measurements recorded" text="Record weight and measurements to compare changes over time."
          action={<button className="btn btn-primary" onClick={() => setEditing("new")}><Plus size={16}/> Add measurement</button>}/>}
      </Card>
    </>}

    {editing && <MeasurementForm initial={editing === "new" ? undefined : editing} onClose={() => setEditing(null)}/>}
    {deleting && <ConfirmDialog title="Delete measurement?" message={<p>Delete the entry from <strong>{showDate(deleting.measured_on)}</strong>? This can't be undone.</p>}
      onCancel={() => setDeleting(null)}
      onConfirm={async () => { if (await run(async () => { await deleteMeasurement(deleting.id); await refresh("measurements"); }, "Measurement deleted.")) setDeleting(null); }}/>}
  </div>;
}
