import { useState, type FormEvent } from "react";
import { subDays } from "date-fns";
import { CalendarDays, Droplets, Footprints, HeartPulse, Moon, Pencil, Plus, Target, Trash2 } from "lucide-react";
import type { DailyHabit } from "../types";
import { useData } from "../hooks/useData";
import { useAction } from "../hooks/useAction";
import { deleteHabit, saveProfile, upsertHabit, type HabitInput } from "../services/fitness";
import { isoDate, pretty, showDate } from "../utils/format";
import { averageSleep, DEFAULT_HABIT_TARGETS, habitCompletion, rangeDays, type HabitTargets } from "../utils/metrics";
import { FormValidator, type FieldErrors } from "../utils/validation";
import { Card, EmptyState, Field, ProgressBar, SectionTitle } from "../components/common/ui";
import { ConfirmDialog, FormActions, Modal } from "../components/common/Modal";
import { BarsChart } from "../components/common/Charts";

export function HabitForm({ initial, date, onClose }: { initial?: DailyHabit; date: string; onClose: () => void }) {
  const { habits, refresh } = useData();
  const { run, busy } = useAction();
  const [errors, setErrors] = useState<FieldErrors>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const input: HabitInput = {
      tracked_on: v.date("tracked_on", "Date", { notFuture: true }),
      water_ml: v.number("water_ml", { label: "Water", min: 0, max: 15000, integer: true }) ?? 0,
      sleep_hours: v.number("sleep_hours", { label: "Sleep", min: 0, max: 24 }),
      steps: v.number("steps", { label: "Steps", min: 0, max: 200000, integer: true }),
      notes: v.text("notes", { label: "Notes", max: 2000 }),
    };
    setErrors(v.errors);
    if (!v.ok) return;
    const existing = habits.find(h => h.tracked_on === input.tracked_on && h.id !== initial?.id);
    if (initial && existing) { setErrors({ tracked_on: "Another entry already exists for this date." }); return; }
    const ok = await run(async () => {
      // Moving an entry to a new date: write the new date, then remove the old row.
      await upsertHabit(input);
      if (initial && initial.tracked_on !== input.tracked_on) await deleteHabit(initial.id);
      await refresh("habits");
    }, "Daily habits saved.");
    if (ok) onClose();
  }

  return <Modal title={initial ? "Edit daily habits" : "Log daily habits"} onClose={onClose}>
    <form className="form-grid" onSubmit={submit} noValidate>
      <Field label="Date" error={errors.tracked_on}><input type="date" name="tracked_on" max={isoDate()} defaultValue={initial?.tracked_on ?? date} required/></Field>
      <Field label="Water (ml)" error={errors.water_ml}><input type="number" name="water_ml" min={0} max={15000} step={50} inputMode="numeric" defaultValue={initial?.water_ml ?? 0}/></Field>
      <Field label="Sleep (hours)" error={errors.sleep_hours}><input type="number" name="sleep_hours" min={0} max={24} step={0.25} inputMode="decimal" defaultValue={initial?.sleep_hours ?? ""}/></Field>
      <Field label="Steps" error={errors.steps}><input type="number" name="steps" min={0} max={200000} step={1} inputMode="numeric" defaultValue={initial?.steps ?? ""}/></Field>
      <Field label="Activity notes" error={errors.notes} full><textarea name="notes" rows={2} maxLength={2000} defaultValue={initial?.notes ?? ""} placeholder="Optional — e.g. 30 min walk, rest day"/></Field>
      <FormActions onCancel={onClose} busy={busy} label="Save habits"/>
    </form>
  </Modal>;
}

function TargetsForm({ onClose }: { onClose: () => void }) {
  const { profile, userId, setProfile } = useData();
  const { run, busy } = useAction();
  const [errors, setErrors] = useState<FieldErrors>({});
  const t = profile ?? { ...DEFAULT_HABIT_TARGETS };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const targets: HabitTargets = {
      water_target_ml: v.number("water_target_ml", { label: "Water target", min: 250, max: 15000, integer: true, required: true }),
      sleep_target_hours: v.number("sleep_target_hours", { label: "Sleep target", min: 1, max: 24, required: true }),
      step_target: v.number("step_target", { label: "Step target", min: 100, max: 200000, integer: true, required: true }),
    };
    setErrors(v.errors);
    if (!v.ok || !profile) return;
    const ok = await run(async () => setProfile(await saveProfile({ ...profile, id: userId, ...targets })), "Habit targets saved.");
    if (ok) onClose();
  }
  return <Modal title="Daily habit targets" onClose={onClose}>
    <form className="form-grid" onSubmit={submit} noValidate>
      <Field label="Water (ml)" error={errors.water_target_ml}><input type="number" name="water_target_ml" min={250} step={50} defaultValue={t.water_target_ml}/></Field>
      <Field label="Sleep (hours)" error={errors.sleep_target_hours}><input type="number" name="sleep_target_hours" min={1} max={24} step={0.5} defaultValue={t.sleep_target_hours}/></Field>
      <Field label="Steps" error={errors.step_target}><input type="number" name="step_target" min={100} step={500} defaultValue={t.step_target}/></Field>
      <FormActions onCancel={onClose} busy={busy} label="Save targets"/>
    </form>
  </Modal>;
}

export function HabitsPage() {
  const { habits, profile, refresh } = useData();
  const { run, busy } = useAction();
  const [editing, setEditing] = useState<DailyHabit | "new" | null>(null);
  const [deleting, setDeleting] = useState<DailyHabit | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);

  const today = isoDate();
  const targets: HabitTargets = profile ?? DEFAULT_HABIT_TARGETS;
  const todayHabit = habits.find(h => h.tracked_on === today);
  const done = habitCompletion(todayHabit, targets);
  const week = rangeDays({ from: isoDate(subDays(new Date(), 6)), to: today }).map(d => {
    const h = habits.find(x => x.tracked_on === d);
    return { label: showDate(d, "EEE"), completion: habitCompletion(h, targets).overall };
  });
  const last7 = habits.filter(h => h.tracked_on >= isoDate(subDays(new Date(), 6)));
  const avgSleep = averageSleep(last7);

  async function addWater(ml: number) {
    const base: HabitInput = { tracked_on: today, water_ml: todayHabit?.water_ml ?? 0, sleep_hours: todayHabit?.sleep_hours ?? null, steps: todayHabit?.steps ?? null, notes: todayHabit?.notes ?? null };
    await run(async () => { await upsertHabit({ ...base, water_ml: Math.min(15000, Math.max(0, base.water_ml + ml)) }); await refresh("habits"); }, `${ml > 0 ? "Added" : "Removed"} ${Math.abs(ml)} ml of water.`);
  }

  const rows = [
    { icon: Droplets, label: "Water", value: todayHabit ? `${pretty(todayHabit.water_ml / 1000, 2)} L` : "—", target: `${pretty(targets.water_target_ml / 1000, 1)} L`, pct: done.water },
    { icon: Moon, label: "Sleep", value: todayHabit?.sleep_hours != null ? `${todayHabit.sleep_hours} h` : "—", target: `${targets.sleep_target_hours} h`, pct: done.sleep },
    { icon: Footprints, label: "Steps", value: todayHabit?.steps != null ? pretty(todayHabit.steps) : "—", target: pretty(targets.step_target), pct: done.steps },
  ];

  return <div className="page-stack">
    <SectionTitle title="Habits & recovery" subtitle="Support your training with consistent daily habits."
      action={<><button className="btn btn-ghost" onClick={() => setTargetsOpen(true)}><Target size={16}/> Targets</button>
        <button className="btn btn-primary" onClick={() => setEditing(todayHabit ?? "new")}><Plus size={17}/> Log today</button></>}/>

    <div className="content-grid">
      <Card title="Today" subtitle={showDate(today, "EEEE, dd MMMM")} action={<span className="completion-pill">{done.overall}% complete</span>}>
        <div className="habit-rows">{rows.map(r => <div className="habit-row" key={r.label}>
          <span className="quick-icon green"><r.icon size={17}/></span>
          <div><div className="habit-row-top"><strong>{r.label}</strong><span>{r.value} <small>/ {r.target}</small></span></div>
            <ProgressBar value={r.pct * 100} label={`${r.label} progress`}/></div>
        </div>)}</div>
        <div className="water-quick" role="group" aria-label="Quick water logging">
          <span>Quick water:</span>
          {[250, 500].map(ml => <button key={ml} className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void addWater(ml)}>+{ml} ml</button>)}
          <button className="btn btn-ghost btn-sm" disabled={busy || !todayHabit?.water_ml} onClick={() => void addWater(-250)}>−250 ml</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(todayHabit ?? "new")}><Pencil size={13}/> Sleep & steps</button>
        </div>
      </Card>
      <Card title="Weekly progress" subtitle="Daily completion across water, sleep and steps"
        action={<span className="soft-tag">{avgSleep != null ? `Avg sleep ${avgSleep} h` : "No sleep logged"}</span>}>
        {last7.length ? <BarsChart data={week} x="label" y="completion" unit="%" name="Completion" height={210}/>
          : <EmptyState icon={CalendarDays} title="No entries this week" text="Log today's habits to start your weekly view."/>}
      </Card>
    </div>

    <Card title="Habit history" subtitle="One entry per day · newest first">
      {habits.length ? <div className="table-wrap"><table>
        <thead><tr><th>Date</th><th>Water</th><th>Sleep</th><th>Steps</th><th>Completion</th><th>Notes</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{habits.map(h => <tr key={h.id}>
          <td>{showDate(h.tracked_on)}</td><td>{pretty(h.water_ml)} ml</td><td>{h.sleep_hours != null ? `${h.sleep_hours} h` : "—"}</td>
          <td>{h.steps != null ? pretty(h.steps) : "—"}</td><td>{habitCompletion(h, targets).overall}%</td><td className="cell-notes">{h.notes || "—"}</td>
          <td><div className="row-actions">
            <button className="icon-button" onClick={() => setEditing(h)} aria-label={`Edit habits for ${showDate(h.tracked_on)}`}><Pencil size={15}/></button>
            <button className="icon-button danger" onClick={() => setDeleting(h)} aria-label={`Delete habits for ${showDate(h.tracked_on)}`}><Trash2 size={15}/></button>
          </div></td>
        </tr>)}</tbody>
      </table></div> : <EmptyState icon={HeartPulse} title="Start your habit history" text="Log your water, sleep and steps to spot patterns over time."/>}
    </Card>

    {editing && <HabitForm initial={editing === "new" ? undefined : editing} date={today} onClose={() => setEditing(null)}/>}
    {targetsOpen && <TargetsForm onClose={() => setTargetsOpen(false)}/>}
    {deleting && <ConfirmDialog title="Delete habit entry?" message={<p>Delete the entry for <strong>{showDate(deleting.tracked_on)}</strong>?</p>}
      onCancel={() => setDeleting(null)}
      onConfirm={async () => { if (await run(async () => { await deleteHabit(deleting.id); await refresh("habits"); }, "Habit entry deleted.")) setDeleting(null); }}/>}
  </div>;
}
