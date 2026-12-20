import React from "react";
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  BookOpen,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Route,
} from "lucide-react";
import { Alert, useLoad } from "../components/WorkspaceTools";
import WorkspaceShortcuts from "../components/WorkspaceShortcuts";
import PredictionNotice, { isSynthetic } from "../components/PredictionNotice";
import {
  asPercent,
  completion,
  PlacementRow,
  ProgressBar,
  ProgressLink,
} from "../components/StudentMeters";
export function StudentDashboard({ user, setPage }) {
  const checks = useLoad("/students");
  const plans = useLoad("/career-plans");
  const rows = checks.data?.students || [];
  const latest = rows[0];
  const estimate = asPercent(latest?.probability);
  const plan = plans.data?.plans?.[0];
  const { done, total, percent } = completion(plan?.tasks || []);
  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">YOUR PLACEMENT JOURNEY</span>
          <h1>
            Welcome, {user.name.split(" ")[0]} <span>✳</span>
          </h1>
          <p>Your next opportunity starts with knowing your strengths.</p>
        </div>
        <button
          type="button"
          className="button-primary"
          onClick={() => setPage("Mock interviews")}
        >
          <MessageSquare size={18} /> Practice a mock interview
        </button>
      </div>
      <Alert message={checks.error} retry={checks.reload} />
      <div className="student-hero">
        <div>
          <span className="hero-label">
            <Sparkles size={15} /> YOUR PERSONAL PLACEMENT SPACE
          </span>
          <h2>
            Build confidence.
            <br />
            <em>See what’s possible.</em>
          </h2>
          <p>
            Use your academic and practical experience to get an estimate of
            your placement readiness.
          </p>
          <button
            className="hero-action"
            onClick={() => setPage("Placement check")}
          >
            Start a placement check <ArrowRight size={16} />
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-a" />
          <div className="orbit orbit-b" />
          <div className="hero-core">
            <GraduationCap size={37} />
          </div>
          <div className="floating-card floating-a">
            <TrendingUp size={17} />
            <span>
              <b>Keep growing</b>
              <small>Every skill adds up</small>
            </span>
          </div>
          <div className="floating-card floating-b">
            <CheckCircle2 size={17} />
            <span>
              <b>Your next step</b>
              <small>Starts with a check-in</small>
            </span>
          </div>
        </div>
      </div>
      <div className="stats-grid student-stats">
        <article className="stat-card">
          <div className="stat-label">
            Checks completed
            <span className="stat-icon green">
              <Activity size={18} />
            </span>
          </div>
          <strong>{checks.data ? rows.length : "—"}</strong>
          <small>Your saved placement assessments</small>
        </article>
        <article className="stat-card">
          <div className="stat-label">
            Latest estimate
            <span className="stat-icon blue">
              <BriefcaseBusiness size={18} />
            </span>
          </div>
          <strong>{estimate == null ? "—" : estimate + "%"}</strong>
          <ProgressBar value={estimate} label="Latest placement estimate" />
          <small>
            {latest
              ? isSynthetic(latest)
                ? "Synthetic demo · " + latest.prediction
                : latest.data_source || "Source unknown"
              : checks.data
                ? "Complete your first check"
                : "Waiting for saved checks"}
          </small>
          {latest && <PredictionNotice record={latest} compact />}
        </article>
        <article className="stat-card">
          <div className="stat-label">
            Roadmap progress
            <span className="stat-icon gold">
              <Route size={18} />
            </span>
          </div>
          {plans.error ? (
            <Alert message={plans.error} retry={plans.reload} />
          ) : plans.pending ? (
            <small>Loading roadmap…</small>
          ) : percent == null ? (
            <>
              <strong>Ready to start</strong>
              <ProgressLink onClick={() => setPage("Career roadmap")}>
                Create a roadmap
              </ProgressLink>
            </>
          ) : (
            <>
              <strong>{percent}%</strong>
              <ProgressBar
                value={percent}
                label="Latest roadmap completion"
                tone="blue"
              />
              <ProgressLink onClick={() => setPage("Progress")}>
                {done}/{total} tasks · {plan.target_role}
              </ProgressLink>
            </>
          )}
        </article>
      </div>
      <WorkspaceShortcuts
        title="Continue your preparation"
        onNavigate={setPage}
        items={[
          {
            page: "Learning library",
            title: "Learning library",
            detail: "Explore lessons and PDFs",
            icon: BookOpen,
          },
          {
            page: "Skill tests",
            title: "Skill tests",
            detail: "Practice and review answers",
            icon: ClipboardList,
            tone: "blue",
          },
          {
            page: "Resume analyzer",
            title: "Resume analyzer",
            detail: "Review role skill coverage",
            icon: FileCheck2,
            tone: "gold",
          },
          {
            page: "Career roadmap",
            title: "Career roadmap",
            detail: "Plan your weekly goals",
            icon: Route,
          },
        ]}
      />
      <section className="panel student-history">
        <div className="panel-head">
          <div>
            <span className="eyebrow">YOUR RECORD</span>
            <h2>Recent placement checks</h2>
          </div>
          <ProgressLink onClick={() => setPage("Progress")}>
            View progress
          </ProgressLink>
        </div>
        {checks.pending ? (
          <p role="status">Loading saved checks…</p>
        ) : (
          !checks.error &&
          (rows.length ? (
            <div className="score-list">
              {rows.slice(0, 5).map((record, i) => (
                <PlacementRow
                  key={record.id || i}
                  record={record}
                  previous={rows[i + 1]}
                />
              ))}
            </div>
          ) : (
            <div className="empty">No placement checks saved yet.</div>
          ))
        )}
      </section>
      <div className="student-footnote">
        <Clock3 size={15} /> Each estimate uses the model active when you saved
        that check.
      </div>
    </>
  );
}
