/**
 * Small form validator. Collects one message per field so forms can show
 * inline errors, and returns typed, trimmed values.
 */
export type FieldErrors = Record<string, string>;

type NumberRule = { label: string; min?: number; max?: number; integer?: boolean; required?: boolean };
type TextRule = { label: string; max: number; required?: boolean };

export class FormValidator {
  readonly errors: FieldErrors = {};
  constructor(private readonly data: FormData | Record<string, unknown>) {}

  private raw(name: string): string {
    const v = this.data instanceof FormData ? this.data.get(name) : this.data[name];
    return v === null || v === undefined ? "" : String(v).trim();
  }

  text(name: string, rule: TextRule & { required: true }): string;
  text(name: string, rule: TextRule): string | null;
  text(name: string, rule: TextRule): string | null {
    const v = this.raw(name);
    if (!v) {
      if (rule.required) this.errors[name] = `${rule.label} is required.`;
      return rule.required ? "" : null;
    }
    if (v.length > rule.max) this.errors[name] = `${rule.label} must be ${rule.max} characters or fewer.`;
    return v;
  }

  number(name: string, rule: NumberRule & { required: true }): number;
  number(name: string, rule: NumberRule): number | null;
  number(name: string, rule: NumberRule): number | null {
    const v = this.raw(name);
    if (v === "") {
      if (rule.required) this.errors[name] = `${rule.label} is required.`;
      return rule.required ? 0 : null;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) { this.errors[name] = `${rule.label} must be a number.`; return null; }
    if (rule.integer && !Number.isInteger(n)) { this.errors[name] = `${rule.label} must be a whole number.`; return null; }
    if (rule.min !== undefined && n < rule.min) this.errors[name] = `${rule.label} must be at least ${rule.min}.`;
    else if (rule.max !== undefined && n > rule.max) this.errors[name] = `${rule.label} must be at most ${rule.max}.`;
    return n;
  }

  date(name: string, label: string, opts: { notFuture?: boolean } = {}): string {
    const v = this.raw(name);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
      this.errors[name] = `${label} must be a valid date.`;
      return v;
    }
    if (opts.notFuture) {
      const today = new Date(); today.setHours(23, 59, 59, 999);
      if (new Date(`${v}T00:00:00`) > today) this.errors[name] = `${label} cannot be in the future.`;
    }
    return v;
  }

  time(name: string, label: string): string | null {
    const v = this.raw(name);
    if (!v) return null;
    if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v)) { this.errors[name] = `${label} must be a valid time.`; return null; }
    return v;
  }

  oneOf<T extends string>(name: string, label: string, options: readonly T[]): T {
    const v = this.raw(name) as T;
    if (!options.includes(v)) this.errors[name] = `Choose a valid ${label.toLowerCase()}.`;
    return v;
  }

  fail(name: string, message: string) { this.errors[name] = message; }

  get ok(): boolean { return Object.keys(this.errors).length === 0; }
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export function validatePhotoFile(file: { name: string; type: string; size: number }): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type) || !["jpg", "jpeg", "png", "webp"].includes(ext)) {
    return "Only JPG, JPEG, PNG or WebP images are allowed.";
  }
  if (file.size <= 0) return "The selected file is empty.";
  if (file.size > PHOTO_MAX_BYTES) return "Images must be 5 MB or smaller.";
  return null;
}
