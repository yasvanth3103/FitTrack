import { useState } from "react";
import type { DateRange } from "../../types";
import { presetRange, type RangePreset } from "../../utils/metrics";

const PRESETS: { key: RangePreset; label: string }[] = [
  { key: "7d", label: "7 days" }, { key: "30d", label: "30 days" }, { key: "90d", label: "90 days" }, { key: "custom", label: "Custom" },
];

export function useRangeFilter(initial: Exclude<RangePreset, "custom"> = "30d") {
  const [preset, setPreset] = useState<RangePreset>(initial);
  const [range, setRange] = useState<DateRange>(() => presetRange(initial));
  return { preset, range, setPreset, setRange };
}

export function RangeFilter({ preset, range, setPreset, setRange }: ReturnType<typeof useRangeFilter>) {
  return <div className="range-filter">
    <div className="segmented" role="group" aria-label="Date range">
      {PRESETS.map(p => <button key={p.key} type="button" aria-pressed={preset === p.key} className={preset === p.key ? "active" : ""}
        onClick={() => { setPreset(p.key); if (p.key !== "custom") setRange(presetRange(p.key)); }}>{p.label}</button>)}
    </div>
    {preset === "custom" && <div className="custom-range">
      <label><span className="sr-only">From</span><input type="date" value={range.from} max={range.to} aria-label="From date"
        onChange={e => e.target.value && setRange({ ...range, from: e.target.value })}/></label>
      <span>–</span>
      <label><span className="sr-only">To</span><input type="date" value={range.to} min={range.from} aria-label="To date"
        onChange={e => e.target.value && setRange({ ...range, to: e.target.value })}/></label>
    </div>}
  </div>;
}
