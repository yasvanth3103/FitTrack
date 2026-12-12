import { useMemo, useState } from "react";
import { startOfWeek } from "date-fns";
import { Activity, BarChart3, CalendarDays, Clock3, Dumbbell, Trophy } from "lucide-react";
import { useData } from "../../hooks/useData";
import { isoDate, pretty, showDate } from "../../utils/format";
import { averageDuration, exerciseHistory, monthlyTrend, muscleDistribution, personalRecords, weeklyTrend, workoutVolume } from "../../utils/workoutStats";
import { BarsChart, RankedBars, TrendChart } from "../common/Charts";
import { Card, EmptyState, Metric } from "../common/ui";

export function WorkoutAnalytics() {
  const { workouts, exercises } = useData();
  const completed = useMemo(() => workouts.filter(w => w.status === "completed"), [workouts]);
  const records = useMemo(() => personalRecords(workouts), [workouts]);
  const exerciseById = useMemo(() => new Map(exercises.map(e => [e.id, e])), [exercises]);
  const trainedIds = [...records.keys()].sort((a, b) => (exerciseById.get(a)?.name ?? "").localeCompare(exerciseById.get(b)?.name ?? ""));
  const [selected, setSelected] = useState<string>("");
  const exerciseId = selected && records.has(selected) ? selected : trainedIds[0] ?? "";
  const history = useMemo(() => (exerciseId ? exerciseHistory(workouts, exerciseId) : []), [workouts, exerciseId]);

  const weekStart = isoDate(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const thisWeek = completed.filter(w => w.performed_on >= weekStart).length;
  const totalVolume = completed.reduce((s, w) => s + workoutVolume(w), 0);
  const avg = averageDuration(completed);
  const weekly = weeklyTrend(completed, 12);
  const monthly = monthlyTrend(completed, 6);
  const muscles = muscleDistribution(workouts, exercises);

  if (!workouts.length) return <Card><EmptyState icon={BarChart3} title="No training data yet" text="Complete a workout with logged sets to unlock analytics and personal records."/></Card>;

  return <div className="page-stack">
    <div className="metrics-grid">
      <Metric label="Completed workouts" value={pretty(completed.length)} icon={Dumbbell} note={`${workouts.length - completed.length} in progress`}/>
      <Metric label="This week" value={pretty(thisWeek)} icon={CalendarDays} note="Since Monday"/>
      <Metric label="Total volume" value={pretty(totalVolume)} unit="kg" icon={Activity} note="Weight × reps, completed sets"/>
      <Metric label="Avg duration" value={avg ? pretty(avg) : "—"} unit="min" icon={Clock3} note={avg ? "Workouts with a duration" : "Add durations when finishing"}/>
    </div>
    <div className="content-grid equal">
      <Card title="Weekly workouts" subtitle="Completed sessions, last 12 weeks"><BarsChart data={weekly} x="label" y="workouts" name="Workouts" unit="workouts"/></Card>
      <Card title="Weekly training volume" subtitle="kg lifted (weight × reps), last 12 weeks"><BarsChart data={weekly} x="label" y="volume" name="Volume" unit="kg" color="#3f8f73"/></Card>
    </div>
    <div className="content-grid equal">
      <Card title="Monthly workouts" subtitle="Completed sessions, last 6 months"><BarsChart data={monthly} x="label" y="workouts" name="Workouts" unit="workouts"/></Card>
      <Card title="Muscle group distribution" subtitle="Completed sets per muscle group">
        {muscles.length ? <RankedBars data={muscles} label="group" value="sets" unit="sets"/> : <EmptyState icon={BarChart3} title="No completed sets yet" text="Mark sets as done to see which muscles you train most."/>}
      </Card>
    </div>
    <Card title="Exercise performance" subtitle="Top set weight per session"
      action={trainedIds.length ? <select value={exerciseId} onChange={e => setSelected(e.target.value)} aria-label="Choose exercise">
        {trainedIds.map(id => <option key={id} value={id}>{exerciseById.get(id)?.name ?? "Unknown"}</option>)}</select> : undefined}>
      {history.length >= 2 ? <TrendChart data={history} x="label" y="topWeight" unit="kg" name="Top set" area={false}/>
        : <EmptyState icon={Activity} title={history.length ? "One session logged" : "No completed sets yet"} text="Log this exercise in at least two workouts to see a trend."/>}
    </Card>
    <Card title="Personal records" subtitle="From completed sets with at least one rep">
      {records.size ? <div className="table-wrap"><table>
        <thead><tr><th>Exercise</th><th>Max weight</th><th>Previous best</th><th>Max reps</th><th>Est. 1RM</th><th>Last session</th></tr></thead>
        <tbody>{trainedIds.map(id => {
          const r = records.get(id)!;
          return <tr key={id}>
            <td><strong>{exerciseById.get(id)?.name ?? "Unknown"}</strong></td>
            <td>{r.maxWeight ? <><Trophy size={12} className="pr-icon"/> {pretty(r.maxWeight.value, 1)} kg × {r.maxWeight.reps}<small className="cell-sub">{showDate(r.maxWeight.date, "dd MMM yy")}</small></> : "—"}</td>
            <td>{r.previousMaxWeight ? <>{pretty(r.previousMaxWeight.value, 1)} kg<small className="cell-sub">{showDate(r.previousMaxWeight.date, "dd MMM yy")}</small></> : "—"}</td>
            <td>{r.maxReps ? <>{r.maxReps.value} reps{r.maxReps.weight > 0 ? ` @ ${pretty(r.maxReps.weight, 1)} kg` : ""}<small className="cell-sub">{showDate(r.maxReps.date, "dd MMM yy")}</small></> : "—"}</td>
            <td>{r.bestOneRepMax ? <>{pretty(r.bestOneRepMax.value, 1)} kg<small className="cell-sub">{showDate(r.bestOneRepMax.date, "dd MMM yy")}</small></> : "—"}</td>
            <td>{r.lastPerformance ? <>{pretty(r.lastPerformance.topWeight, 1)} kg × {r.lastPerformance.topReps}<small className="cell-sub">{showDate(r.lastPerformance.date, "dd MMM yy")}</small></> : "—"}</td>
          </tr>;
        })}</tbody>
      </table></div> : <EmptyState icon={Trophy} title="No records yet" text="Personal records appear once you complete sets."/>}
      <p className="helper">Estimated 1RM uses the Epley formula and is only calculated for loaded sets of 1–12 reps.</p>
    </Card>
  </div>;
}
