import { Activity, Database, RefreshCw } from "lucide-react";
import { isSupabaseConfigured, supabaseConfigError } from "./supabase";
import { signOut, useAuth } from "./hooks/useAuth";
import { DataProvider, useData } from "./hooks/useData";
import { ToastProvider } from "./hooks/useToast";
import { useRoute } from "./hooks/useRoute";
import { AppLayout } from "./components/layout/AppLayout";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { PageSkeleton } from "./components/common/ui";
import { AuthPage, SetupPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { WorkoutsPage } from "./pages/WorkoutsPage";
import { NutritionPage } from "./pages/NutritionPage";
import { BodyPage } from "./pages/BodyPage";
import { HabitsPage } from "./pages/HabitsPage";
import { ProfilePage, SettingsPage } from "./pages/AccountPages";

export default function App() {
  return <ToastProvider><Root/></ToastProvider>;
}

function Root() {
  const { user, ready } = useAuth();
  if (!isSupabaseConfigured) return <SetupPage error={supabaseConfigError}/>;
  if (!ready) return <div className="loading-screen"><div className="brand-mark"><Activity/></div><p>Loading FitTrack…</p></div>;
  if (!user) return <AuthPage/>;
  // Keyed by user so switching accounts never shows the previous user's data.
  return <DataProvider key={user.id} userId={user.id}><Shell email={user.email ?? ""}/></DataProvider>;
}

function Shell({ email }: { email: string }) {
  const { route, navigate } = useRoute();
  const { profile, loading, error, schemaMissing, reloadAll } = useData();

  let content;
  if (loading) content = <PageSkeleton/>;
  else if (schemaMissing) content = <MigrationNotice onRetry={reloadAll}/>;
  else content = <>
    {error && <div className="notice notice-error" role="alert"><span>Some data couldn't be loaded: {error}</span><button className="btn btn-ghost" onClick={() => void reloadAll()}><RefreshCw size={14}/> Retry</button></div>}
    <ErrorBoundary resetKey={route.page + (route.id ?? "")}>
      {route.page === "dashboard" && <DashboardPage navigate={navigate}/>}
      {route.page === "workouts" && <WorkoutsPage workoutId={route.id} navigate={navigate}/>}
      {route.page === "nutrition" && <NutritionPage/>}
      {route.page === "body" && <BodyPage/>}
      {route.page === "habits" && <HabitsPage/>}
      {route.page === "profile" && <ProfilePage email={email}/>}
      {route.page === "settings" && <SettingsPage email={email}/>}
    </ErrorBoundary>
  </>;

  return <AppLayout page={route.page} onNavigate={p => navigate(p)} name={profile?.full_name ?? null} email={email} onSignOut={() => void signOut()}>
    {content}
  </AppLayout>;
}

function MigrationNotice({ onRetry }: { onRetry: () => Promise<void> }) {
  return <div className="card migration-card" role="alert">
    <span className="metric-icon"><Database size={20}/></span>
    <div>
      <h3>One database update is needed</h3>
      <p>This version of FitTrack uses new tables (exercises, sets, photo metadata) that aren't in your Supabase database yet. Your existing data is safe.</p>
      <ol>
        <li>Open Supabase Dashboard → <strong>SQL Editor</strong>.</li>
        <li>Paste the full contents of <code>supabase/migrations/002_complete_fittrack.sql</code> and click <strong>Run</strong>.</li>
        <li>Come back here and press <strong>Check again</strong>.</li>
      </ol>
      <button className="btn btn-primary" onClick={() => void onRetry()}><RefreshCw size={15}/> Check again</button>
    </div>
  </div>;
}
