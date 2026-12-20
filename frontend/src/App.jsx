import React, { useEffect, useState } from "react";
import { api, clearSession, token } from "./api";
import AppLayout from "./components/AppLayout";
import AuthPage from "./pages/AuthPage";
const AdminDashboard = React.lazy(() => import("./pages/AdminDashboard"));
import { StudentDashboard } from "./pages/StudentDashboard";
import PlacementCheck from "./pages/PlacementCheck";
import StudentProgress from "./pages/StudentProgress";
import CareerPlan from "./pages/CareerPlan";
import WorkspacePage, { Simulator } from "./pages/WorkspacePage";
import ReadinessWorkspace, { READINESS_PAGES } from "./pages/ReadinessWorkspace";

export default function App() {
  const [user, setUser] = useState(null),
    [checking, setChecking] = useState(true),
    [page, setPage] = useState(""),
    [assessmentDrive, setAssessmentDrive] = useState(null),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!token()) {
      setChecking(false);
      return;
    }
    api("/auth/me")
      .then((d) => setUser(d.user))
      .catch(() => clearSession())
      .finally(() => setChecking(false));
  }, []);
  useEffect(() => {
    if (user) setPage(user.role === "admin" ? "Overview" : "My dashboard");
  }, [user]);
  function logout() {
    clearSession();
    setUser(null);
    setAssessmentDrive(null);
    setPage("");
  }
  useEffect(() => {
    window.addEventListener("session-expired", logout);
    return () => window.removeEventListener("session-expired", logout);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  if (checking)
    return (
      <div className="loading-screen">
        <div className="loading-mark">G</div>
        <span>Preparing your workspace…</span>
      </div>
    );
  if (!user) return <AuthPage onAuth={setUser} />;
  const admin = user.role === "admin";
  function navigate(next, { reload = false } = {}) {
    if (reload && next === page) {
      setRefresh((n) => n + 1);
      window.scrollTo(0, 0);
    }
    setAssessmentDrive(null);
    setPage(next);
  }
  return (
    <AppLayout user={user} page={page} setPage={navigate} onLogout={logout}>
      {READINESS_PAGES.includes(page) ? (
        <ReadinessWorkspace key={page + refresh} page={page} setPage={navigate} />
      ) : admin ? (
        !page || ["Overview", "Students", "Data & models"].includes(page) ? (
          <React.Suspense fallback={<p>Loading dashboard…</p>}>
            <AdminDashboard page={page || "Overview"} setPage={setPage} />
          </React.Suspense>
        ) : (
          <WorkspacePage key={page + refresh} page={page} />
        )
      ) : page === "Progress" ? (
        <StudentProgress setPage={navigate} />
      ) : page === "Career simulator" ? (
        <Simulator />
      ) : !["My dashboard", "Placement check", "Career plan"].includes(page) &&
        page ? (
        <WorkspacePage
          key={page + refresh}
          page={page}
          returnDrive={assessmentDrive}
          onPlacementCheck={(drive) => {
            setAssessmentDrive(drive);
            setPage("Placement check");
          }}
        />
      ) : page === "Placement check" ? (
        <PlacementCheck
          setPage={navigate}
          returnDrive={assessmentDrive}
          onReturn={() => setPage("Placement drives")}
          onSaved={() => setRefresh((n) => n + 1)}
        />
      ) : page === "Career plan" ? (
        <CareerPlan setPage={setPage} />
      ) : (
        <StudentDashboard key={refresh} user={user} setPage={setPage} />
      )}
    </AppLayout>
  );
}
