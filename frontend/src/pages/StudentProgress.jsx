import React, { useState } from "react";
import {
  ArrowRight,
  ClipboardCheck,
  Compass,
  Download,
  GraduationCap,
  Mic,
  Route,
} from "lucide-react";
import { download } from "../api";
import {
  Alert,
  post,
  useAction,
  useLoad,
  when,
} from "../components/WorkspaceTools";
import {
  PlacementRow,
  ProgressLink,
  RoadmapBar,
  ScoreRow,
} from "../components/StudentMeters";

function Roadmaps({ initialPlans, setPage }) {
  const [plans, setPlans] = useState(initialPlans);
  const [selected, setSelected] = useState("");
  const plan = plans.find((p) => p.id === selected) || plans[0];
  const { run, busy, error, setError } = useAction();
  function update(task) {
    run(async () => {
      const { plan: updated } = await post(
        `/career-plans/${plan.id}/tasks/${task.id}`,
        {
          status: task.status === "complete" ? "pending" : "complete",
          evidence: task.evidence || "",
        },
        "PATCH",
      );
      setPlans((current) =>
        current.map((p) => (p.id === updated.id ? updated : p)),
      );
    });
  }
  return (
    <section className="panel tool-panel roadmap-overview">
      <div className="tool-row">
        <h2 className="tool-title">
          <span>
            <Route size={21} />
          </span>
          Roadmap progress
        </h2>
        {plans.length > 1 && (
          <select
            value={plan.id}
            aria-label="Choose a roadmap"
            disabled={busy}
            onChange={(e) => {
              setSelected(e.target.value);
              setError("");
            }}
          >
            {plans.map((p, i) => (
              <option value={p.id} key={p.id}>
                #{plans.length - i} · {p.target_role}
              </option>
            ))}
          </select>
        )}
      </div>
      {plan ? (
        <>
          <div className="tool-row">
            <div className="plan-description">
              <b>
                {plans.length === 1 && plan.target_role + " · "}
                {plan.duration} days
              </b>
              {plan.created_at && <span>Started {when(plan.created_at)}</span>}
            </div>
            <ProgressLink onClick={() => setPage("Career roadmap")}>
              Open roadmaps
            </ProgressLink>
          </div>
          <RoadmapBar key={plan.id} plan={plan} onUpdate={update} busy={busy} />
          <Alert message={error} />
        </>
      ) : (
        <div className="progress-empty">
          <Compass size={32} />
          <div>
            <h3>Choose your first career goal</h3>
            <p>
              Set a target role and weekly hours to start tracking tasks here.
            </p>
          </div>
          <button
            className="button-primary"
            onClick={() => setPage("Career roadmap")}
          >
            Create roadmap <ArrowRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}

const activities = [
  {
    key: "assessments",
    label: "Placement checks",
    icon: GraduationCap,
    page: "Placement check",
    action: "Start a placement check",
    hint: "Select a bar to review the profile and model used for that estimate.",
  },
  {
    key: "tests",
    label: "Skill tests",
    icon: ClipboardCheck,
    page: "Skill tests",
    action: "Take a skill test",
    hint: "Select a score to review the questions you missed.",
  },
  {
    key: "interviews",
    label: "Interviews",
    icon: Mic,
    page: "Mock interviews",
    action: "Practice an interview",
    hint: "These bars show practice keyword coverage. Select a session to see topics to revisit.",
  },
];

function PracticeRow({ type, row }) {
  const test = type === "tests";
  const date = when(row.completed_at || row.created_at);
  const feedback = Array.isArray(row.feedback) ? row.feedback : [];
  const answers = Array.isArray(row.answers) ? row.answers : [];
  const missed = test
    ? feedback
        .filter(
          (item) =>
            item?.correct === false && typeof item.question === "string",
        )
        .map((item) => item.question)
    : [
        ...new Set(
          answers
            .flatMap((a) => a?.feedback?.missing_topics || [])
            .filter((t) => typeof t === "string"),
        ),
      ];
  const score = test
    ? row.total > 0 && Number.isFinite(row.score)
      ? Math.round((100 * row.score) / row.total)
      : null
    : row.summary;
  return (
    <ScoreRow
      title={test ? row.category : row.role}
      subtitle={[
        date,
        row.difficulty,
        test
          ? `${row.score ?? "—"}/${row.total ?? "—"} correct`
          : "Keyword coverage",
      ]
        .filter(Boolean)
        .join(" · ")}
      value={score}
      tone={test ? "blue" : "purple"}
      label={test ? "Test score" : "Interview keyword coverage"}
    >
      {test && row.profile_confirmed && <b>Added to profile</b>}
      {missed?.length ? (
        <>
          <b>{test ? "Questions to review" : "Topics to revisit"}</b>
          <ul>
            {missed.map((topic, i) => (
              <li key={i}>{topic}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          {score === 100
            ? test
              ? "All answers correct."
              : "All practice keywords mentioned."
            : "No further feedback recorded."}
        </p>
      )}
    </ScoreRow>
  );
}

function ActivityHistory({ data, setPage }) {
  const [active, setActive] = useState(activities[0]);
  const [limit, setLimit] = useState(5);
  const items = {
    assessments: data.assessments || [],
    tests: data.tests || [],
    interviews: (data.interviews || []).filter((i) => i?.status === "complete"),
  };
  const rows = items[active.key];
  return (
    <section className="panel tool-panel activity-history">
      <div className="tool-row">
        <h2>Activity history</h2>
        {rows.length > 0 && (
          <ProgressLink onClick={() => setPage(active.page)}>
            {active.action}
          </ProgressLink>
        )}
      </div>
      <div
        className="activity-filters"
        role="group"
        aria-label="Activity history"
      >
        {activities.map((item) => (
          <button
            type="button"
            key={item.key}
            aria-pressed={active.key === item.key}
            onClick={() => {
              setActive(item);
              setLimit(5);
            }}
          >
            <item.icon size={21} aria-hidden="true" />
            <span>{item.label}</span>
            <b>{items[item.key].length}</b>
          </button>
        ))}
      </div>
      {!rows.length ? (
        <div className="progress-empty">
          <div>
            <h3>No completed {active.label.toLowerCase()} yet</h3>
            <p>Finish your first activity to see the result here.</p>
          </div>
          <button
            className="button-secondary"
            onClick={() => setPage(active.page)}
          >
            {active.action}
            <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <>
          <p>{active.hint}</p>
          <div className="score-list" key={active.key}>
            {rows
              .slice(0, limit)
              .map((r, i) =>
                active.key === "assessments" ? (
                  <PlacementRow
                    key={r.id || i}
                    record={r}
                    previous={rows[i + 1]}
                  />
                ) : (
                  <PracticeRow key={r.id || i} type={active.key} row={r} />
                ),
              )}
          </div>
          {limit < rows.length && (
            <button
              className="button-secondary"
              onClick={() => setLimit(limit + 5)}
            >
              Show more
            </button>
          )}
        </>
      )}
    </section>
  );
}

export default function StudentProgress({ setPage }) {
  const { data, pending, error, reload } = useLoad("/progress");
  const report = useAction();
  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">STUDENT WORKSPACE</span>
          <h1>Progress</h1>
          <p>Track weekly tasks and explore your saved results.</p>
        </div>
        <button
          className="button-primary"
          disabled={report.busy}
          onClick={() =>
            report.run(() =>
              download("/reports/readiness", "gradpath-readiness.pdf"),
            )
          }
        >
          <Download size={17} />
          {report.busy ? "Preparing report…" : "Download readiness report"}
        </button>
      </div>
      <div className="tool-stack">
        <Alert message={report.error} />
        <Alert message={error} retry={reload} />
        {pending && !data && <p role="status">Loading your progress…</p>}
        {data && (
          <>
            <Roadmaps initialPlans={data.plans || []} setPage={setPage} />
            <ActivityHistory data={data} setPage={setPage} />
          </>
        )}
      </div>
    </>
  );
}
