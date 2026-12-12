import { useState, type FormEvent } from "react";
import { Activity, ShieldCheck } from "lucide-react";
import { signIn, signUp } from "../hooks/useAuth";
import { errorMessage } from "../services/client";

export function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    const name = String(fd.get("full_name") || "").trim();
    setError(""); setInfo("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError("Enter a valid email address."); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (mode === "signup" && password !== String(fd.get("confirm") || "")) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      if (mode === "signin") await signIn(email, password);
      else {
        const active = await signUp(email, password, name);
        if (!active) { setInfo("Account created. Check your email to confirm your address, then sign in."); setMode("signin"); }
      }
    } catch (err) {
      const msg = errorMessage(err);
      setError(/invalid login credentials/i.test(msg) ? "Incorrect email or password." : /email not confirmed/i.test(msg) ? "Please confirm your email address first — check your inbox." : msg);
    } finally {
      setBusy(false);
    }
  }

  return <div className="auth-page"><div className="auth-card">
    <div className="auth-brand"><div className="brand-mark"><Activity/></div><span>fittrack</span></div>
    <span className="eyebrow">YOUR PERSONAL FITNESS SPACE</span>
    <h1>{mode === "signin" ? "Welcome back." : "Start your journey."}</h1>
    <p>Track your habits. Understand your progress. Keep moving forward.</p>
    <form onSubmit={submit} className="auth-form" noValidate>
      {mode === "signup" && <label className="field">Your name<input name="full_name" autoComplete="name" placeholder="Optional" maxLength={80}/></label>}
      <label className="field">Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required/></label>
      <label className="field">Password<input name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} placeholder="At least 8 characters" required/></label>
      {mode === "signup" && <label className="field">Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required/></label>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      {info && <div className="auth-info" role="status">{info}</div>}
      <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
    </form>
    <div className="auth-switch">{mode === "signin" ? "New to FitTrack?" : "Already have an account?"}{" "}
      <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); }}>{mode === "signin" ? "Create an account" : "Sign in"}</button></div>
    <div className="auth-foot"><ShieldCheck size={14}/> Your personal fitness data is private and protected.</div>
  </div></div>;
}

export function SetupPage({ error }: { error?: string | null }) {
  return <div className="setup-page"><div className="setup-card">
    <div className="auth-brand"><div className="brand-mark"><Activity/></div><span>fittrack</span></div>
    <h1>One quick setup step.</h1>
    <p>Connect your Supabase project to enable secure sign-in and cloud data storage.</p>
    {error && <div className="auth-error" role="alert" style={{ marginBottom: 18 }}><strong>Configuration problem:</strong> {error}</div>}
    <ol>
      <li>Create a project at <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com</a>.</li>
      <li>Run <code>supabase/schema.sql</code>, then <code>supabase/migrations/002_complete_fittrack.sql</code> in the SQL Editor.</li>
      <li>Copy <code>.env.example</code> to <code>.env</code> and add your project URL and publishable key.</li>
      <li>Restart the dev server.</li>
    </ol>
    <div className="setup-note"><ShieldCheck size={18}/> Never put your Supabase secret or service-role key in a frontend environment variable.</div>
  </div></div>;
}
