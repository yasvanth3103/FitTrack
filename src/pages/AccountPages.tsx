import { useState, type FormEvent } from "react";
import { Download, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import type { Profile } from "../types";
import { useData } from "../hooks/useData";
import { useAction } from "../hooks/useAction";
import { changePassword, signOut } from "../hooks/useAuth";
import { saveProfile } from "../services/fitness";
import { initials, isoDate } from "../utils/format";
import { FormValidator, type FieldErrors } from "../utils/validation";
import { Card, Field, SectionTitle } from "../components/common/ui";

export function ProfilePage({ email }: { email: string }) {
  const { profile, userId, setProfile } = useData();
  const { run, busy } = useAction();
  const [errors, setErrors] = useState<FieldErrors>({});
  if (!profile) return null;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const next: Profile = {
      id: userId,
      full_name: v.text("full_name", { label: "Name", max: 80 }),
      goal_weight_kg: v.number("goal_weight_kg", { label: "Goal weight", min: 20, max: 500 }),
      daily_calorie_target: v.number("daily_calorie_target", { label: "Calorie target", min: 500, max: 10000, integer: true, required: true }),
      daily_protein_target_g: v.number("daily_protein_target_g", { label: "Protein target", min: 0, max: 1000, integer: true, required: true }),
      daily_carbs_target_g: v.number("daily_carbs_target_g", { label: "Carbohydrate target", min: 0, max: 1500, integer: true, required: true }),
      daily_fat_target_g: v.number("daily_fat_target_g", { label: "Fat target", min: 0, max: 1000, integer: true, required: true }),
      water_target_ml: v.number("water_target_ml", { label: "Water target", min: 250, max: 15000, integer: true, required: true }),
      sleep_target_hours: v.number("sleep_target_hours", { label: "Sleep target", min: 1, max: 24, required: true }),
      step_target: v.number("step_target", { label: "Step target", min: 100, max: 200000, integer: true, required: true }),
    };
    setErrors(v.errors);
    if (v.ok) await run(async () => setProfile(await saveProfile(next)), "Profile saved.");
  }

  const p = profile;
  return <div className="page-stack">
    <SectionTitle title="Profile & goals" subtitle="Your goals drive the targets shown across FitTrack."/>
    <Card>
      <div className="profile-head"><div className="avatar avatar-lg">{initials(p.full_name || email)}</div><div><strong>{p.full_name || "Your account"}</strong><span>{email}</span></div></div>
      <form className="form-grid form-grid-3" onSubmit={submit} noValidate>
        <h4 className="form-section full">About you</h4>
        <Field label="Name" error={errors.full_name}><input name="full_name" maxLength={80} defaultValue={p.full_name ?? ""} autoComplete="name"/></Field>
        <Field label="Goal weight (kg)" error={errors.goal_weight_kg} hint="Shown on weight charts"><input type="number" name="goal_weight_kg" step="0.1" min={20} max={500} defaultValue={p.goal_weight_kg ?? ""}/></Field>
        <h4 className="form-section full">Daily nutrition targets</h4>
        <Field label="Calories (kcal)" error={errors.daily_calorie_target}><input type="number" name="daily_calorie_target" min={500} max={10000} defaultValue={p.daily_calorie_target}/></Field>
        <Field label="Protein (g)" error={errors.daily_protein_target_g}><input type="number" name="daily_protein_target_g" min={0} defaultValue={p.daily_protein_target_g}/></Field>
        <Field label="Carbohydrates (g)" error={errors.daily_carbs_target_g}><input type="number" name="daily_carbs_target_g" min={0} defaultValue={p.daily_carbs_target_g}/></Field>
        <Field label="Fat (g)" error={errors.daily_fat_target_g}><input type="number" name="daily_fat_target_g" min={0} defaultValue={p.daily_fat_target_g}/></Field>
        <h4 className="form-section full">Daily habit targets</h4>
        <Field label="Water (ml)" error={errors.water_target_ml}><input type="number" name="water_target_ml" min={250} step={50} defaultValue={p.water_target_ml}/></Field>
        <Field label="Sleep (hours)" error={errors.sleep_target_hours}><input type="number" name="sleep_target_hours" min={1} max={24} step={0.5} defaultValue={p.sleep_target_hours}/></Field>
        <Field label="Steps" error={errors.step_target}><input type="number" name="step_target" min={100} step={500} defaultValue={p.step_target}/></Field>
        <div className="form-actions full"><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button></div>
      </form>
    </Card>
  </div>;
}

export function SettingsPage({ email }: { email: string }) {
  const data = useData();
  const { run, busy } = useAction();
  const [errors, setErrors] = useState<FieldErrors>({});

  async function submitPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const pw = String(fd.get("password") || "");
    const next: FieldErrors = {};
    if (pw.length < 8) next.password = "Password must be at least 8 characters.";
    else if (pw !== String(fd.get("confirm") || "")) next.confirm = "Passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (await run(() => changePassword(pw), "Password updated.")) form.reset();
  }

  function exportData() {
    const { profile, workouts, exercises, foods, measurements, habits, photos } = data;
    const payload = { exported_at: new Date().toISOString(), profile, workouts, custom_exercises: exercises.filter(x => x.user_id), foods, measurements, habits, photos: photos.map(({ storage_path: _p, ...rest }) => rest) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `fittrack-export-${isoDate()}.json`; a.click();
    URL.revokeObjectURL(url);
  }

  return <div className="page-stack">
    <SectionTitle title="Settings" subtitle="Manage your account and data."/>
    <div className="content-grid equal">
      <Card title="Account" subtitle="Signed in with email and password">
        <dl className="detail-list"><div><dt>Email</dt><dd>{email}</dd></div><div><dt>Data storage</dt><dd>Supabase (private to your account)</dd></div></dl>
        <button className="btn btn-ghost" onClick={() => void signOut()}><LogOut size={15}/> Sign out</button>
      </Card>
      <Card title="Change password" subtitle="Use at least 8 characters">
        <form className="form-grid" onSubmit={submitPassword} noValidate>
          <Field label="New password" error={errors.password} full><input type="password" name="password" autoComplete="new-password" minLength={8}/></Field>
          <Field label="Confirm new password" error={errors.confirm} full><input type="password" name="confirm" autoComplete="new-password" minLength={8}/></Field>
          <div className="form-actions full"><button type="submit" className="btn btn-primary" disabled={busy}><KeyRound size={15}/> {busy ? "Updating…" : "Update password"}</button></div>
        </form>
      </Card>
    </div>
    <Card title="Your data" subtitle="Download everything you've logged as a JSON file">
      <button className="btn btn-ghost" onClick={exportData}><Download size={15}/> Export my data</button>
      <div className="helper-banner"><ShieldCheck size={18}/><span>Every table is protected by Row Level Security, so only your signed-in account can read or change your records. Progress photos live in a private storage bucket and are shown through links that expire after one hour.</span></div>
    </Card>
  </div>;
}
