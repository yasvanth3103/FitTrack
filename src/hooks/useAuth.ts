import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../supabase";

/** Tracks the Supabase session. supabase-js persists and auto-refreshes it. */
export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (active) setSession(data.session); })
      .catch(() => { if (active) setSession(null); })
      .finally(() => { if (active) setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return;
      // Ignore token refreshes for the same user so the app doesn't reload data.
      setSession(prev => (prev?.user.id === next?.user.id && prev?.access_token === next?.access_token ? prev : next));
      setReady(true);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  return { session, user: session?.user ?? null, ready };
}

export async function signIn(email: string, password: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Returns true when the account is active immediately, false when email confirmation is required. */
export async function signUp(email: string, password: string, fullName: string): Promise<boolean> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
  });
  if (error) throw error;
  return !!data.session;
}

export async function signOut() {
  await supabase?.auth.signOut();
}

export async function changePassword(password: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
