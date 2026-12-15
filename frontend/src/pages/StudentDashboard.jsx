import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  GraduationCap,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { api } from "../api";
import StudentTable from "../components/StudentTable";
export function StudentDashboard({ user, setPage }) {
  const [rows, setRows] = useState([]),
    [error, setError] = useState("");
  useEffect(() => {
    api("/students")
      .then((d) => setRows(d.students))
      .catch((e) => setError(e.message));
  }, []);
  const latest = rows[0];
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
      {error && <div className="inline-error">{error}</div>}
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
        <div className="hero-art">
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
          <strong>{rows.length}</strong>
          <small>Your saved placement assessments</small>
        </article>
        <article className="stat-card">
          <div className="stat-label">
            Latest estimate
            <span className="stat-icon blue">
              <BriefcaseBusiness size={18} />
            </span>
          </div>
          <strong>
            {latest ? `${Math.round(latest.probability * 100)}%` : "—"}
          </strong>
          <small>
            {latest
              ? latest.demo_model
                ? "Synthetic demo · " + latest.prediction
                : latest.data_source || "Source unknown"
              : "Complete your first check"}
          </small>
        </article>
        <article className="stat-card">
          <div className="stat-label">
            Profile status
            <span className="stat-icon gold">
              <Users size={18} />
            </span>
          </div>
          <strong>{latest ? "In progress" : "Ready to start"}</strong>
          <small>
            {latest
              ? "You can reassess as skills grow"
              : "Add your academic details to begin"}
          </small>
        </article>
      </div>
      <section className="panel student-history">
        <div className="panel-head">
          <div>
            <span className="eyebrow">YOUR RECORD</span>
            <h2>Recent placement checks</h2>
          </div>
          {rows.length > 0 && (
            <span className="row-count">{rows.length} saved</span>
          )}
        </div>
        <StudentTable rows={rows.slice(0, 5)} />
      </section>
      <div className="student-footnote">
        <Clock3 size={15} /> Predictions are estimates based on the current
        model and should support conversations with your placement advisor.
      </div>
    </>
  );
}
