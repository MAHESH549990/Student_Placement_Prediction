import React from "react";
import {
  ClipboardList,
  FileCheck2,
  BookOpen,
  Mic,
  LayoutDashboard,
  SlidersHorizontal,
  NotebookTabs,
  BriefcaseBusiness,
  BrainCircuit,
  ChartNoAxesCombined,
  Compass,
  GraduationCap,
  LogOut,
  Menu,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import HeaderActions from "./HeaderActions";

export default function AppLayout({ user, page, setPage, onLogout, children }) {
  const [open, setOpen] = React.useState(false);
  const admin = user.role === "admin";
  const nav = admin
    ? [
        ["Overview", ChartNoAxesCombined],
        ["Students", Users],
        ["Training & skill gaps", Compass],
        ["Companies & drives", BriefcaseBusiness],
        ["Applications & outcomes", Users],
        ["Question bank", BrainCircuit],
        ["Learning resources", Compass],
        ["Model versions", ChartNoAxesCombined],
        ["Data & models", Settings2],
      ]
    : [
        ["My dashboard", LayoutDashboard],
        ["Placement check", BrainCircuit],
        ["Career simulator", SlidersHorizontal],
        ["Career roadmap", Compass],
        ["Skill tests", ClipboardList],
        ["Learning library", BookOpen],
        ["Resume analyzer", FileCheck2],
        ["Mock interviews", Mic],
        ["Placement drives", BriefcaseBusiness],
        ["My applications", NotebookTabs],
        ["Progress", ChartNoAxesCombined],
      ];
  React.useEffect(() => {
    const escape = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  return (
    <div className="shell">
      {open && (
        <button
          className="nav-dismiss"
          aria-label="Dismiss menu"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`sidebar ${open ? "show" : ""}`}>
        <div className="brand">
          <span className="brand-icon">
            <GraduationCap size={22} />
          </span>
          GradPath<span className="brand-dot">.</span>
          <button
            className="close-menu"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="workspace">
          <span className="workspace-icon">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <b>{admin ? "Placement office" : user.name}</b>
            <small>{admin ? "Administrator" : "Student portal"}</small>
          </div>
        </div>
        <span className="nav-title">
          {admin ? "ADMINISTRATION" : "YOUR SPACE"}
        </span>
        <nav aria-label="Workspace">
          {nav.map(([name, Icon]) => (
            <button
              className={`nav-link ${page === name ? "selected" : ""}`}
              key={name}
              aria-current={page === name ? "page" : undefined}
              onClick={() => {
                setPage(name);
                setOpen(false);
              }}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <div className="side-grow" />
        <div className="private-note">
          <ShieldCheck size={17} />
          <span>
            <b>Private workspace</b>
            <small>Your account data is protected.</small>
          </span>
        </div>
        <div className="account">
          <div className="account-avatar">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="account-label">
            <b>{user.name}</b>
            <small>{user.email}</small>
          </div>
          <button onClick={onLogout} title="Sign out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label="Open menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Menu size={21} />
          </button>
          <div className="crumb">
            <span>GradPath</span>
            <span>/</span>
            <b>{page}</b>
          </div>
          <HeaderActions user={user} setPage={setPage} onLogout={onLogout} />
        </header>
        <div className="page-content">
          {children}
          <footer className="footer">
            <span>GradPath · Placement intelligence</span>
            <span>Predictions are estimates and support career guidance.</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
