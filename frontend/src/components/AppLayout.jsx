import React from "react";
import {
  Bell,
  ClipboardList,
  FileCheck2,
  Github,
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
  UserRound,
  Users,
  X,
} from "lucide-react";
export default function AppLayout({ user, page, setPage, onLogout, children }) {
  const [open, setOpen] = React.useState(false),
    [profileOpen, setProfileOpen] = React.useState(false);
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
        ["Resume analyzer", FileCheck2],
        ["Mock interviews", Mic],
        ["Portfolio analyzer", Github],
        ["Placement drives", BriefcaseBusiness],
        ["My applications", NotebookTabs],
        ["Progress", ChartNoAxesCombined],
        ["Notifications", Bell],
      ];
  React.useEffect(() => {
    const escape = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        setProfileOpen(false);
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
          <div className="header-actions">
            <div className="top-role">
              <span className="online-dot" />
              {admin ? "Admin workspace" : "Student workspace"}
            </div>
            <div className="profile-menu-wrap">
              <button
                className={`profile-trigger ${profileOpen ? "is-open" : ""}`}
                aria-label="View profile"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen(!profileOpen)}
              >
                <UserRound size={17} />
              </button>
              {profileOpen && (
                <>
                  <button
                    className="profile-dismiss"
                    aria-label="Close profile details"
                    onClick={() => setProfileOpen(false)}
                  />
                  <section className="profile-popover">
                    <div className="profile-popover-head">
                      <span className="profile-large-avatar">
                        {user.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span>
                        <b>{user.name}</b>
                        <small>{user.email}</small>
                      </span>
                    </div>
                    <div className="profile-detail">
                      <span>ACCOUNT TYPE</span>
                      <b
                        className={`role-badge ${admin ? "admin-role" : "student-role"}`}
                      >
                        {admin ? "Administrator" : "Student"}
                      </b>
                    </div>
                    <div className="profile-detail">
                      <span>ACCOUNT ID</span>
                      <code title={user.id}>{user.id || "—"}</code>
                    </div>
                    <button className="profile-signout" onClick={onLogout}>
                      <LogOut size={15} /> Sign out
                    </button>
                  </section>
                </>
              )}
            </div>
          </div>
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
