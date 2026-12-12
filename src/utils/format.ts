import { format, parseISO } from "date-fns";

export function pretty(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value);
}

export function signed(value: number, digits = 1): string {
  return `${value > 0 ? "+" : ""}${pretty(value, digits)}`;
}

export function initials(name?: string | null): string {
  return (name || "FT").split(/[\s@.]+/).filter(Boolean).map(x => x[0]).join("").slice(0, 2).toUpperCase();
}

/** Local calendar date as yyyy-MM-dd (never UTC-shifted). */
export function isoDate(d: Date = new Date()): string {
  return format(d, "yyyy-MM-dd");
}

/** Parse a yyyy-MM-dd string as a local date. */
export function fromIso(day: string): Date {
  return parseISO(day);
}

export function showDate(day: string, pattern = "dd MMM yyyy"): string {
  return format(fromIso(day), pattern);
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function toNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
