import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../supabase";

export class ServiceError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

/** True when the database is missing tables/columns from migration 002. */
export function isSchemaError(e: unknown): boolean {
  return e instanceof ServiceError && (e.code === "PGRST205" || e.code === "42703" || e.code === "PGRST202" || e.code === "PGRST204");
}

export function db(): SupabaseClient {
  if (!supabase) throw new ServiceError("Supabase is not configured.");
  return supabase;
}

export function friendlyError(error: PostgrestError | { message: string; code?: string }): ServiceError {
  const code = error.code;
  const map: Record<string, string> = {
    "23505": "A record for this date already exists. Edit the existing entry instead.",
    "23503": "This item is still used by other records and cannot be removed.",
    "23514": "One of the values is outside the allowed range.",
    "42501": "You don't have permission to change this record.",
    PGRST205: "The database is missing FitTrack tables. Run the latest SQL migration in Supabase.",
    PGRST202: "The database is missing a FitTrack function. Run the latest SQL migration in Supabase.",
    "42703": "The database is missing FitTrack columns. Run the latest SQL migration in Supabase.",
    PGRST204: "The database is missing FitTrack columns. Run the latest SQL migration in Supabase.",
  };
  return new ServiceError((code && map[code]) || error.message || "Something went wrong.", code);
}

/** Unwrap a Supabase response, throwing a friendly ServiceError on failure. */
export function unwrap<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw friendlyError(res.error);
  return res.data as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return typeof e === "string" ? e : "Something went wrong.";
}
