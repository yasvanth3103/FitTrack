import type { ComponentType, CSSProperties, ReactNode } from "react";
import { TrendingUp } from "lucide-react";

export type IconType = ComponentType<{ size?: number | string; className?: string }>;

export function Card({ children, className = "", title, subtitle, action }: {
  children?: ReactNode; className?: string; title?: string; subtitle?: string; action?: ReactNode;
}) {
  return <section className={`card ${className}`}>
    {(title || action) && <div className="card-heading"><div>{title && <h3>{title}</h3>}{subtitle && <p>{subtitle}</p>}</div>{action}</div>}
    {children}
  </section>;
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return <div className="section-title"><div><h2>{title}</h2><p>{subtitle}</p></div>{action && <div className="section-actions">{action}</div>}</div>;
}

export function Metric({ label, value, unit, icon: Icon, note, tone = "neutral" }: {
  label: string; value: string; unit?: string; icon: IconType; note?: string; tone?: "neutral" | "good" | "bad";
}) {
  return <Card className="metric-card">
    <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={18}/></span></div>
    <div className="metric-value">{value}{unit && <small>{unit}</small>}</div>
    {note && <div className={`metric-note tone-${tone}`}><TrendingUp size={13}/>{note}</div>}
  </Card>;
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: IconType; title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><div><Icon size={22}/></div><strong>{title}</strong><p>{text}</p>{action && <div className="empty-action">{action}</div>}</div>;
}

export function Skeleton({ height = 16, width = "100%", style }: { height?: number; width?: number | string; style?: CSSProperties }) {
  return <span className="skeleton" style={{ height, width, ...style }} aria-hidden="true"/>;
}

export function PageSkeleton() {
  return <div className="page-stack" aria-busy="true" aria-label="Loading">
    <Skeleton height={28} width={260}/>
    <div className="metrics-grid">{Array.from({ length: 4 }, (_, i) => <div className="card" key={i}><Skeleton width="50%"/><Skeleton height={30} width="70%" style={{ marginTop: 16 }}/></div>)}</div>
    <div className="content-grid"><div className="card"><Skeleton height={240}/></div><div className="card"><Skeleton height={240}/></div></div>
  </div>;
}

export function Field({ label, error, children, full, hint }: { label: string; error?: string; children: ReactNode; full?: boolean; hint?: string }) {
  return <label className={`field ${full ? "full" : ""} ${error ? "has-error" : ""}`}>
    <span>{label}</span>
    {children}
    {error ? <small className="field-error" role="alert">{error}</small> : hint ? <small className="field-hint">{hint}</small> : null}
  </label>;
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { key: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return <div className="tabs" role="tablist" aria-label={label}>
    {tabs.map(t => <button key={t.key} role="tab" type="button" aria-selected={value === t.key} className={`tab ${value === t.key ? "active" : ""}`} onClick={() => onChange(t.key)}>{t.label}</button>)}
  </div>;
}

export function ProgressBar({ value, color = "#15966b", label }: { value: number; color?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return <div className="macro-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
    <span style={{ width: `${pct}%`, background: color }}/>
  </div>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "amber" | "blue" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
