import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { Activity, Apple, Dumbbell, HeartPulse, LayoutDashboard, LogOut, Menu, Scale, Settings, Sparkles, UserRound, X } from "lucide-react";
import type { PageKey } from "../../hooks/useRoute";
import { initials } from "../../utils/format";
import type { IconType } from "../common/ui";

export const NAV: { key: PageKey; label: string; title: string; icon: IconType }[] = [
  { key: "dashboard", label: "Dashboard", title: "Your fitness overview", icon: LayoutDashboard },
  { key: "workouts", label: "Workouts", title: "Workouts", icon: Dumbbell },
  { key: "nutrition", label: "Nutrition", title: "Nutrition", icon: Apple },
  { key: "body", label: "Body Progress", title: "Body progress", icon: Scale },
  { key: "habits", label: "Habits", title: "Habits & recovery", icon: HeartPulse },
  { key: "profile", label: "Profile", title: "Profile & goals", icon: UserRound },
  { key: "settings", label: "Settings", title: "Settings", icon: Settings },
];

export function AppLayout({ page, onNavigate, name, email, onSignOut, children }: {
  page: PageKey; onNavigate: (p: PageKey) => void; name: string | null; email: string; onSignOut: () => void; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const current = NAV.find(n => n.key === page) ?? NAV[0];
  const go = (p: PageKey) => { onNavigate(p); setOpen(false); };

  return <div className="app-shell">
    <a href="#main" className="skip-link">Skip to content</a>
    <aside className={`sidebar ${open ? "sidebar-open" : ""}`} aria-label="Main navigation">
      <div className="brand"><div className="brand-mark"><Activity size={21}/></div><span>fittrack</span>
        <button className="mobile-close icon-button" onClick={() => setOpen(false)} aria-label="Close menu"><X/></button></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{NAV.slice(0, 5).map(({ key, label, icon: Icon }) =>
        <button key={key} className={`nav-item ${page === key ? "active" : ""}`} aria-current={page === key ? "page" : undefined} onClick={() => go(key)}>
          <Icon size={18}/><span>{label}</span>{page === key && <span className="nav-dot"/>}
        </button>)}</nav>
      <div className="nav-label nav-label-spaced">ACCOUNT</div>
      <nav>{NAV.slice(5).map(({ key, label, icon: Icon }) =>
        <button key={key} className={`nav-item ${page === key ? "active" : ""}`} aria-current={page === key ? "page" : undefined} onClick={() => go(key)}>
          <Icon size={18}/><span>{label}</span>
        </button>)}</nav>
      <div className="sidebar-bottom">
        <div className="tip-card"><div className="tip-icon"><Sparkles size={17}/></div><strong>Consistency wins.</strong><p>Small steps today build stronger habits tomorrow.</p></div>
        <div className="user-row"><div className="avatar">{initials(name || email)}</div>
          <div className="user-info"><strong>{name || "Your account"}</strong><span>{email}</span></div>
          <button className="icon-button" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={17}/></button></div>
      </div>
    </aside>
    {open && <div className="nav-scrim" onClick={() => setOpen(false)}/>}
    <main className="main-content" id="main">
      <header className="topbar">
        <div className="topbar-left">
          <button className="mobile-menu icon-button" onClick={() => setOpen(true)} aria-label="Open menu"><Menu/></button>
          <div><div className="eyebrow">{format(new Date(), "EEEE, MMMM d, yyyy")}</div><h1>{current.title}</h1></div>
        </div>
        <div className="topbar-actions">
          <span className="sync-status"><span/> Cloud synced</span>
          <button className="avatar avatar-button" onClick={() => go("profile")} aria-label="Open profile">{initials(name || email)}</button>
        </div>
      </header>
      {children}
    </main>
  </div>;
}
