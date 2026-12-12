/**
 * Reusable Recharts wrappers with one visual language: thin marks, recessive
 * grid, rounded bar ends, a tooltip on every chart and one y-axis per chart.
 */
import type { ReactNode } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { pretty } from "../../utils/format";

export const CHART_COLORS = { primary: "#15966b", protein: "#15966b", carbs: "#d69a3d", fat: "#6d82c4", muted: "#c9d6ce" };
const AXIS = { fill: "#7d8a82", fontSize: 11 };
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
/** Short tick labels (2.2k) so large values never clip; decimals only for small-range axes like body weight. */
const tick = (digits: number) => (v: unknown) => (Math.abs(Number(v)) >= 1000 ? compact.format(Number(v)) : pretty(Number(v), digits));
const TOOLTIP = { contentStyle: { border: "1px solid #e5ebe7", borderRadius: 10, boxShadow: "0 8px 24px #1d392014", fontSize: 12 }, cursor: { stroke: "#cfdcd4", strokeWidth: 1 } };

function Frame({ height = 230, children }: { height?: number; children: ReactNode }) {
  return <div className="chart-wrap" style={{ height }}><ResponsiveContainer width="100%" height="100%">{children as React.ReactElement}</ResponsiveContainer></div>;
}

type Row = Record<string, string | number | null | boolean>;

export function TrendChart({ data, x, y, unit, name, height, target, area = true }: {
  data: Row[]; x: string; y: string; unit: string; name: string; height?: number; target?: number | null; area?: boolean;
}) {
  const fmt = (v: unknown) => [`${pretty(Number(v), 1)} ${unit}`, name] as [string, string];
  const common = { data, margin: { top: 10, right: 12, left: 0, bottom: 0 } };
  const axes = <>
    <CartesianGrid stroke="#eef2ef" vertical={false}/>
    <XAxis dataKey={x} tick={AXIS} axisLine={false} tickLine={false} minTickGap={18}/>
    <YAxis domain={["auto", "auto"]} tick={AXIS} axisLine={false} tickLine={false} width={44} tickFormatter={tick(1)} tickCount={5}/>
    <Tooltip {...TOOLTIP} formatter={fmt}/>
    {target != null && <ReferenceLine y={target} stroke="#9aa79f" strokeDasharray="4 4" label={{ value: `Goal ${pretty(target, 1)}`, fill: "#7d8a82", fontSize: 10, position: "insideTopRight" }}/>}
  </>;
  return <Frame height={height}>
    {area
      ? <AreaChart {...common}>
          <defs><linearGradient id={`fill-${y}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART_COLORS.primary} stopOpacity={0.2}/><stop offset="100%" stopColor={CHART_COLORS.primary} stopOpacity={0}/></linearGradient></defs>
          {axes}
          <Area type="monotone" dataKey={y} name={name} stroke={CHART_COLORS.primary} strokeWidth={2} fill={`url(#fill-${y})`} connectNulls dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 5 }}/>
        </AreaChart>
      : <LineChart {...common}>
          {axes}
          <Line type="monotone" dataKey={y} name={name} stroke={CHART_COLORS.primary} strokeWidth={2} connectNulls dot={{ r: 3, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 5 }}/>
        </LineChart>}
  </Frame>;
}

export function BarsChart({ data, x, y, unit, name, height, target, color = CHART_COLORS.primary, digits = 0 }: {
  data: Row[]; x: string; y: string; unit?: string; name: string; height?: number; target?: number | null; color?: string; digits?: number;
}) {
  return <Frame height={height}>
    <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} barCategoryGap="22%">
      <CartesianGrid stroke="#eef2ef" vertical={false}/>
      <XAxis dataKey={x} tick={AXIS} axisLine={false} tickLine={false} minTickGap={8}/>
      <YAxis tick={AXIS} axisLine={false} tickLine={false} width={44} allowDecimals={digits > 0} tickFormatter={tick(digits)}/>
      <Tooltip {...TOOLTIP} cursor={{ fill: "#f2f7f4" }} formatter={(v: unknown) => [`${pretty(Number(v), digits)}${unit ? ` ${unit}` : ""}`, name]}/>
      {target != null && <ReferenceLine y={target} stroke="#9aa79f" strokeDasharray="4 4" label={{ value: `Goal ${pretty(target)}`, fill: "#7d8a82", fontSize: 10, position: "insideTopRight" }}/>}
      <Bar dataKey={y} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36}/>
    </BarChart>
  </Frame>;
}

/** Horizontal bars for ranked categories (e.g. sets per muscle group). */
export function RankedBars({ data, label, value, unit }: { data: Row[]; label: string; value: string; unit: string }) {
  return <Frame height={Math.max(160, data.length * 34 + 20)}>
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }} barCategoryGap="24%">
      <CartesianGrid stroke="#eef2ef" horizontal={false}/>
      <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false}/>
      <YAxis type="category" dataKey={label} tick={{ ...AXIS, fill: "#4f5f55" }} axisLine={false} tickLine={false} width={86}/>
      <Tooltip {...TOOLTIP} cursor={{ fill: "#f2f7f4" }} formatter={(v: unknown) => [`${pretty(Number(v))} ${unit}`, "Completed"]}/>
      <Bar dataKey={value} fill={CHART_COLORS.primary} radius={[0, 4, 4, 0]} maxBarSize={22}/>
    </BarChart>
  </Frame>;
}

/** Calorie share by macro. Always shown with a labelled breakdown (amber is low-contrast on white). */
export function MacroDonut({ data }: { data: { name: string; kcal: number; grams: number; pct: number }[] }) {
  const color = (n: string) => (n === "Protein" ? CHART_COLORS.protein : n === "Carbs" ? CHART_COLORS.carbs : CHART_COLORS.fat);
  return <div className="macro-donut">
    <div style={{ width: 150, height: 150 }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="kcal" nameKey="name" innerRadius={44} outerRadius={70} paddingAngle={2} stroke="#fff" strokeWidth={2}>
            {data.map(d => <Cell key={d.name} fill={color(d.name)}/>)}
          </Pie>
          <Tooltip {...TOOLTIP} formatter={(v: unknown, n: unknown) => [`${pretty(Number(v))} kcal`, String(n)]}/>
        </PieChart>
      </ResponsiveContainer>
    </div>
    <ul className="donut-legend">
      {data.map(d => <li key={d.name}><span className="swatch" style={{ background: color(d.name) }}/><span>{d.name}</span><strong>{pretty(d.pct, 1)}%</strong><small>{pretty(d.grams, 0)} g</small></li>)}
    </ul>
  </div>;
}
