import { useMemo, useState, type FormEvent } from "react";
import { addDays, subDays } from "date-fns";
import { Apple, ChevronLeft, ChevronRight, Flame, Pencil, Plus, Trash2, Utensils, Wheat, Droplet, Beef } from "lucide-react";
import { MEAL_TYPES, type FoodEntry, type MealType } from "../types";
import { useData } from "../hooks/useData";
import { useAction } from "../hooks/useAction";
import { createFood, deleteFood, updateFood, type FoodInput } from "../services/fitness";
import { fromIso, isoDate, pretty, showDate } from "../utils/format";
import { caloriesByDay, macroDistribution, nutritionTotals, rangeDays } from "../utils/metrics";
import { FormValidator, type FieldErrors } from "../utils/validation";
import { Card, EmptyState, Field, Metric, ProgressBar, SectionTitle } from "../components/common/ui";
import { ConfirmDialog, FormActions, Modal } from "../components/common/Modal";
import { BarsChart, CHART_COLORS, MacroDonut } from "../components/common/Charts";

export function FoodForm({ initial, defaultDate, defaultMeal, onClose }: { initial?: FoodEntry; defaultDate: string; defaultMeal?: MealType; onClose: () => void }) {
  const { refresh } = useData();
  const { run, busy } = useAction();
  const [errors, setErrors] = useState<FieldErrors>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const input: FoodInput = {
      eaten_on: v.date("eaten_on", "Date", { notFuture: true }),
      eaten_at: v.time("eaten_at", "Time"),
      meal_type: v.oneOf("meal_type", "Meal", MEAL_TYPES),
      food_name: v.text("food_name", { label: "Food name", max: 160, required: true }),
      quantity: v.number("quantity", { label: "Serving size", min: 0.01, max: 100000, required: true }),
      quantity_unit: v.text("quantity_unit", { label: "Unit", max: 40 }) ?? "serving",
      calories: v.number("calories", { label: "Calories", min: 0, max: 20000, required: true }),
      protein_g: v.number("protein_g", { label: "Protein", min: 0, max: 2000 }) ?? 0,
      carbs_g: v.number("carbs_g", { label: "Carbohydrates", min: 0, max: 2000 }) ?? 0,
      fat_g: v.number("fat_g", { label: "Fat", min: 0, max: 2000 }) ?? 0,
    };
    setErrors(v.errors);
    if (!v.ok) return;
    const ok = await run(async () => {
      if (initial) await updateFood(initial.id, input); else await createFood(input);
      await refresh("foods");
    }, initial ? "Food entry updated." : "Food entry added.");
    if (ok) onClose();
  }

  return <Modal title={initial ? "Edit food entry" : "Add food entry"} onClose={onClose}>
    <form className="form-grid" onSubmit={submit} noValidate>
      <Field label="Food name" error={errors.food_name} full><input name="food_name" defaultValue={initial?.food_name ?? ""} maxLength={160} placeholder="e.g. Chicken breast and rice" required/></Field>
      <Field label="Meal" error={errors.meal_type}><select name="meal_type" defaultValue={initial?.meal_type ?? defaultMeal ?? "Breakfast"}>{MEAL_TYPES.map(m => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Date" error={errors.eaten_on}><input type="date" name="eaten_on" max={isoDate()} defaultValue={initial?.eaten_on ?? defaultDate} required/></Field>
      <Field label="Time" error={errors.eaten_at} hint="Optional"><input type="time" name="eaten_at" defaultValue={initial?.eaten_at ?? ""}/></Field>
      <Field label="Serving size" error={errors.quantity}><input type="number" name="quantity" min={0.01} step="any" inputMode="decimal" defaultValue={initial?.quantity ?? 1} required/></Field>
      <Field label="Unit" error={errors.quantity_unit}><input name="quantity_unit" maxLength={40} defaultValue={initial?.quantity_unit ?? "serving"} placeholder="serving, g, cup…"/></Field>
      <Field label="Calories (kcal)" error={errors.calories}><input type="number" name="calories" min={0} step="any" inputMode="decimal" defaultValue={initial?.calories ?? ""} required/></Field>
      <Field label="Protein (g)" error={errors.protein_g}><input type="number" name="protein_g" min={0} step="0.1" inputMode="decimal" defaultValue={initial?.protein_g ?? 0}/></Field>
      <Field label="Carbohydrates (g)" error={errors.carbs_g}><input type="number" name="carbs_g" min={0} step="0.1" inputMode="decimal" defaultValue={initial?.carbs_g ?? 0}/></Field>
      <Field label="Fat (g)" error={errors.fat_g}><input type="number" name="fat_g" min={0} step="0.1" inputMode="decimal" defaultValue={initial?.fat_g ?? 0}/></Field>
      <p className="helper full">Enter values for the whole serving you ate. FitTrack doesn't use a food database — totals come only from what you log.</p>
      <FormActions onCancel={onClose} busy={busy} label={initial ? "Save changes" : "Add food"}/>
    </form>
  </Modal>;
}

export function NutritionPage() {
  const { foods, profile, refresh } = useData();
  const { run } = useAction();
  const [day, setDay] = useState(isoDate());
  const [editing, setEditing] = useState<{ entry?: FoodEntry; meal?: MealType } | null>(null);
  const [deleting, setDeleting] = useState<FoodEntry | null>(null);

  const dayFoods = useMemo(() => foods.filter(f => f.eaten_on === day), [foods, day]);
  const totals = nutritionTotals(dayFoods);
  const target = profile?.daily_calorie_target ?? 2200;
  const remaining = target - totals.calories;
  const weekDays = rangeDays({ from: isoDate(subDays(fromIso(day), 6)), to: day });
  const week = caloriesByDay(foods.filter(f => f.eaten_on >= weekDays[0] && f.eaten_on <= day), weekDays);
  const loggedDays = week.filter(d => d.logged);
  const weekAvg = loggedDays.length ? loggedDays.reduce((s, d) => s + d.calories, 0) / loggedDays.length : 0;
  const weekMacros = macroDistribution(nutritionTotals(foods.filter(f => f.eaten_on >= weekDays[0] && f.eaten_on <= day)));
  const isToday = day === isoDate();

  const macroTargets = [
    { label: "Protein", value: totals.protein, target: profile?.daily_protein_target_g ?? 140, color: CHART_COLORS.protein },
    { label: "Carbs", value: totals.carbs, target: profile?.daily_carbs_target_g ?? 220, color: CHART_COLORS.carbs },
    { label: "Fat", value: totals.fat, target: profile?.daily_fat_target_g ?? 70, color: CHART_COLORS.fat },
  ];

  return <div className="page-stack">
    <SectionTitle title="Nutrition" subtitle="Track what you eat and understand your daily macros."
      action={<button className="btn btn-primary" onClick={() => setEditing({})}><Plus size={17}/> Add food</button>}/>

    <div className="day-switcher">
      <button className="icon-button" onClick={() => setDay(isoDate(subDays(fromIso(day), 1)))} aria-label="Previous day"><ChevronLeft size={18}/></button>
      <label><span className="sr-only">Choose day</span><input type="date" value={day} max={isoDate()} onChange={e => e.target.value && setDay(e.target.value)}/></label>
      <button className="icon-button" onClick={() => setDay(isoDate(addDays(fromIso(day), 1)))} disabled={isToday} aria-label="Next day"><ChevronRight size={18}/></button>
      <strong>{isToday ? "Today" : showDate(day, "EEEE, dd MMM")}</strong>
      {!isToday && <button className="btn btn-ghost btn-sm" onClick={() => setDay(isoDate())}>Jump to today</button>}
    </div>

    <div className="metrics-grid">
      <Metric label="Calories" value={pretty(totals.calories)} unit={`/ ${pretty(target)} kcal`} icon={Flame}
        note={remaining >= 0 ? `${pretty(remaining)} kcal remaining` : `${pretty(-remaining)} kcal over goal`} tone={remaining >= 0 ? "good" : "bad"}/>
      <Metric label="Protein" value={pretty(totals.protein, 1)} unit="g" icon={Beef} note={`Goal ${macroTargets[0].target} g`}/>
      <Metric label="Carbohydrates" value={pretty(totals.carbs, 1)} unit="g" icon={Wheat} note={`Goal ${macroTargets[1].target} g`}/>
      <Metric label="Fat" value={pretty(totals.fat, 1)} unit="g" icon={Droplet} note={`Goal ${macroTargets[2].target} g`}/>
    </div>

    <div className="content-grid">
      <Card title="Food diary" subtitle={showDate(day, "EEEE, dd MMMM yyyy")} action={<span className="soft-tag">{pretty(totals.calories)} / {pretty(target)} kcal</span>}>
        {MEAL_TYPES.map(meal => {
          const items = dayFoods.filter(f => f.meal_type === meal).sort((a, b) => (a.eaten_at ?? "99").localeCompare(b.eaten_at ?? "99"));
          return <div className="meal-group" key={meal}>
            <div className="meal-heading"><strong>{meal}</strong><span>{pretty(nutritionTotals(items).calories)} kcal
              <button className="icon-button" onClick={() => setEditing({ meal })} aria-label={`Add food to ${meal}`}><Plus size={15}/></button></span></div>
            {items.length ? items.map(f => <div className="food-row" key={f.id}>
              <div className="food-dot"><Apple size={16}/></div>
              <div className="food-info"><strong>{f.food_name}</strong>
                <small>{f.eaten_at ? `${f.eaten_at} · ` : ""}{pretty(f.quantity, 2)} {f.quantity_unit} · P {pretty(f.protein_g, 1)}g · C {pretty(f.carbs_g, 1)}g · F {pretty(f.fat_g, 1)}g</small></div>
              <strong>{pretty(f.calories)} kcal</strong>
              <div className="row-actions">
                <button className="icon-button" onClick={() => setEditing({ entry: f })} aria-label={`Edit ${f.food_name}`}><Pencil size={14}/></button>
                <button className="icon-button danger" onClick={() => setDeleting(f)} aria-label={`Delete ${f.food_name}`}><Trash2 size={14}/></button>
              </div>
            </div>) : <p className="empty-meal">No entries</p>}
          </div>;
        })}
      </Card>
      <Card title="Daily targets" subtitle="Progress towards your goals">
        <div className="calorie-ring" style={{ "--progress": `${Math.min(100, (totals.calories / target) * 100)}%` } as React.CSSProperties}>
          <div><strong>{pretty(totals.calories)}</strong><span>of {pretty(target)} kcal</span></div>
        </div>
        <div className="macro-list">{macroTargets.map(m => <div className="macro-row" key={m.label}>
          <div><span>{m.label}</span><strong>{pretty(m.value, 1)}g <small>/ {m.target}g</small></strong></div>
          <ProgressBar value={m.target ? (m.value / m.target) * 100 : 0} color={m.color} label={`${m.label} progress`}/>
        </div>)}</div>
      </Card>
    </div>

    <div className="content-grid">
      <Card title="Weekly overview" subtitle={`Calories, ${showDate(weekDays[0], "dd MMM")} – ${showDate(day, "dd MMM")}`}
        action={<span className="soft-tag">{loggedDays.length ? `Avg ${pretty(weekAvg)} kcal on ${loggedDays.length} logged day${loggedDays.length > 1 ? "s" : ""}` : "No entries"}</span>}>
        {loggedDays.length ? <BarsChart data={week} x="label" y="calories" unit="kcal" name="Calories" target={target}/>
          : <EmptyState icon={Utensils} title="No food logged this week" text="Add meals to see your weekly calorie pattern."/>}
      </Card>
      <Card title="Weekly macro split" subtitle="Share of calories from protein, carbs and fat">
        {weekMacros.length ? <MacroDonut data={weekMacros}/> : <EmptyState icon={Apple} title="No macros logged" text="Enter protein, carbs and fat with your meals."/>}
      </Card>
    </div>

    {editing && <FoodForm initial={editing.entry} defaultMeal={editing.meal} defaultDate={day} onClose={() => setEditing(null)}/>}
    {deleting && <ConfirmDialog title="Delete food entry?" message={<p>Delete <strong>{deleting.food_name}</strong> ({pretty(deleting.calories)} kcal)?</p>}
      onCancel={() => setDeleting(null)}
      onConfirm={async () => { if (await run(async () => { await deleteFood(deleting.id); await refresh("foods"); }, "Food entry deleted.")) setDeleting(null); }}/>}
  </div>;
}
