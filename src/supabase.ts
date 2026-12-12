import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

// Validate config up front. createClient() throws synchronously on a bad URL,
// and because this runs at module load that would blank the whole app.
function getConfigError(): string | null {
  if (!url || !anonKey) return "VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must both be set in .env.";
  if (!/^https?:\/\//i.test(url)) {
    return `VITE_SUPABASE_URL must be a full URL such as https://<project-id>.supabase.co (got "${url}").`;
  }
  if (anonKey.startsWith("sb_secret_")) {
    return "VITE_SUPABASE_ANON_KEY contains a secret key (sb_secret_…). Secret keys must never be used in the browser. Use the publishable key (sb_publishable_…) or the legacy anon key instead.";
  }
  return null;
}

let configError = getConfigError();
let client: SupabaseClient | null = null;
if (!configError) {
  try {
    client = createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  } catch (e) {
    configError = e instanceof Error ? e.message : String(e);
  }
}

export const supabaseConfigError = configError;
export const isSupabaseConfigured = client !== null;
export const supabase = client;
/** Public project URL and publishable key (safe for the browser). */
export const supabaseUrl = (url ?? "").replace(/\/$/, "");
export const supabasePublishableKey = anonKey ?? "";
