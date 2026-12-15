import React, { useEffect, useState } from "react";
import {
  BookOpen,
  BriefcaseBusiness,
  MessageSquare,
  Settings2,
} from "lucide-react";
import ResumeAnalyzer from "./ResumeAnalyzer";
import Training from "./Training";
import SkillTests from "./SkillTests";
import PortfolioAnalyzer from "./PortfolioAnalyzer";
import { api, download } from "../api";
import {
  Alert,
  Heading,
  Title,
  post,
  useAction,
  useLoad,
  when,
} from "../components/WorkspaceTools";
const roles = [
  "Frontend developer",
  "Backend developer",
  "Data analyst",
  "ML engineer",
];
const fields = {
  role: roles,
  hours: [5, 10, 15, 20, 30, 40],
  duration: [30, 60, 90],
  category: [
    "Quantitative",
    "Logical",
    "Verbal",
    "Python",
    "SQL",
    "JavaScript",
  ],
  difficulty: ["Easy", "Medium"],
  count: [1, 2, 3],
  kind: ["technical", "HR", "project"],
  deadline: "date",
  min_cgpa: "number",
  max_backlogs: "number",
  source_url: "url",
};
const labels = {
  role: "Target role",
  hours: "Hours per week",
  duration: "Duration in days",
  kind: "Interview type",
  count: "Questions",
  min_cgpa: "Minimum CGPA",
  max_backlogs: "Maximum backlogs",
  source_url: "Source URL (optional)",
  cgpa: "CGPA",
};
const label = (k) => labels[k] || k[0].toUpperCase() + k.slice(1);
const configs = {
  "Career roadmap": [
    "/career-plans",
    "plans",
    "Choose a role and turn your skill gaps into weekly tasks.",
    ["role", "hours", "duration"],
    "Generate roadmap",
    BookOpen,
  ],
  "Mock interviews": [
    "/interviews",
    "sessions",
    "Practice one answer at a time and review keyword feedback.",
    ["role", "kind", "difficulty", "count"],
    "Start interview",
    MessageSquare,
  ],
  "Companies & drives": [
    "/drives",
    "drives",
    "Publish a placement drive or update an existing deadline.",
    [
      "title",
      "company",
      "role",
      "deadline",
      "min_cgpa",
      "max_backlogs",
      "source_url",
    ],
    "Create drive",
    BriefcaseBusiness,
  ],
  "Placement drives": [
    "/drives",
    "drives",
    "Check the published criteria and apply to open drives.",
  ],
  "My applications": [
    "/applications",
    "applications",
    "Follow your placement applications and stage history.",
  ],
  "Applications & outcomes": [
    "/applications",
    "applications",
    "Review submitted applications and record verified stage changes.",
  ],
  Progress: [
    "/progress",
    null,
    "Review your saved placement checks and practice history.",
  ],
  Notifications: [
    "/notifications",
    "notifications",
    "Review updates and complete training assigned by the placement office.",
  ],
  "Question bank": [
    "/admin/questions",
    "questions",
    "Create a question or review existing answers and explanations.",
  ],
  "Learning resources": [
    "/resources",
    "resources",
    "Explore the learning links used in student roadmaps.",
  ],
  "Model versions": [
    "/admin/model-versions",
    "versions",
    "Review previous training runs and choose an active version.",
  ],
};
export function Simulator() {
  const [baseline, setBaseline] = useState(null),
    [changes, setChanges] = useState({}),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const keys = ["cgpa", "projects", "internships", "backlogs"];
  useEffect(() => {
    api("/students?limit=1")
      .then((d) => setBaseline(d.students[0] || null))
      .catch((e) => setError(e.message));
  }, []);
  async function compare(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setResult(
        await api("/simulations", {
          method: "POST",
          body: JSON.stringify({ changes }),
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">HYPOTHETICAL PROFILE</span>
          <h1>Career simulator</h1>
          <p>Compare changes using the model from your latest saved check.</p>
        </div>
      </div>
      <section className="panel workspace-panel">
        {error && <p className="inline-error">{error}</p>}
        {baseline ? (
          <form onSubmit={compare}>
            <div className="workspace-grid">
              {keys.map((k) => (
                <label key={k}>
                  {label(k)}
                  <input
                    type="number"
                    min="0"
                    max={k === "cgpa" ? 10 : k.includes("score") ? 100 : 100}
                    step={k === "cgpa" ? "0.01" : "1"}
                    required
                    value={changes[k] ?? baseline[k] ?? ""}
                    onChange={(e) => {
                      setChanges({ ...changes, [k]: e.target.value });
                      setResult(null);
                    }}
                  />
                </label>
              ))}
            </div>
            <button className="button-primary" disabled={busy}>
              Compare scenario
            </button>{" "}
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setChanges({});
                setResult(null);
                setError("");
              }}
            >
              Reset
            </button>
          </form>
        ) : (
          <p>Complete a placement check to start.</p>
        )}
        {result && (
          <div className="workspace-result">
            <h2>
              {Math.round(result.baseline * 100)}% →{" "}
              {Math.round(result.scenario * 100)}%
            </h2>
            <p>
              Change {result.difference_pp} percentage points · Model{" "}
              {result.model_version.slice(0, 8)}
            </p>
            <p>
              {result.demo_model ? "Synthetic demo model · " : ""}
              {result.data_source}
            </p>
            {Object.entries(result.changed).map(([key, v]) => (
              <p key={key}>
                {label(key)} · {v.before} → {v.after}
              </p>
            ))}
            {result.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            <p>Hypothetical changes are not saved to your profile.</p>
          </div>
        )}
      </section>
    </>
  );
}

function Field({ name }) {
  const type = fields[name];
  return (
    <label>
      {label(name)}
      {Array.isArray(type) ? (
        <select name={name}>
          {type.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          required={name !== "source_url"}
          type={type || "text"}
          min={type === "number" ? 0 : undefined}
          max={name === "min_cgpa" ? 10 : undefined}
          step={name === "min_cgpa" ? ".01" : undefined}
          maxLength={name === "source_url" ? 500 : 120}
        />
      )}
    </label>
  );
}
export default function WorkspacePage({ page }) {
  const Screen = {
    "Resume analyzer": ResumeAnalyzer,
    "Skill tests": SkillTests,
    "Portfolio analyzer": PortfolioAnalyzer,
    "Training & skill gaps": Training,
  }[page];
  return Screen ? <Screen /> : <Workspace page={page} />;
}
function Workspace({ page }) {
  const [path, key, description, inputs, submit, Icon = Settings2] =
    configs[page];
  const load = useLoad(path),
    { data } = load,
    { busy, error, run, setError } = useAction();
  const [active, setActive] = useState(null),
    [notice, setNotice] = useState(""),
    [checks, setChecks] = useState({});
  const records = data?.[key] || [];
  const interview = page === "Mock interviews" && active?.status === "active";
  function action(url, body = {}, method = "POST") {
    setNotice("");
    return run(async () => {
      const result = await post(url, body, method);
      if (page === "Mock interviews") setActive(result);
      else if (url.endsWith("/apply")) {
        setChecks((c) => ({ ...c, [result.drive_id]: { applied: true } }));
        setNotice("Application submitted. View it in My applications.");
      } else setNotice(result.message || "Changes saved.");
      load.reload();
      return result;
    });
  }
  function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    for (const k of ["hours", "duration", "count", "min_cgpa", "max_backlogs"])
      if (k in payload) payload[k] = Number(payload[k]);
    action(path, payload).then((result) => {
      if (result && page === "Companies & drives") form.reset();
    });
  }
  return (
    <>
      <Heading title={page} section="GradPath AI">
        {description}
      </Heading>
      {inputs && !interview && (
        <form className="panel workspace-panel" onSubmit={create}>
          <Title icon={Icon}>
            {page === "Career roadmap"
              ? "Plan settings"
              : page === "Mock interviews"
                ? "Interview settings"
                : "New placement drive"}
          </Title>
          <div className="workspace-grid">
            {inputs.map((k) => (
              <Field name={k} key={k} />
            ))}
          </div>
          <button className="button-primary" disabled={busy}>
            {busy ? "Saving…" : submit}
          </button>
        </form>
      )}
      {interview && (
        <form
          className="panel tool-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const field = e.currentTarget.elements.response;
            action("/interviews/" + active.id + "/answers", {
              answer: field.value,
            }).then((out) => {
              if (out) field.value = "";
            });
          }}
        >
          <h2>
            Question {active.answers.length + 1} of {active.questions.length}
          </h2>
          <label>
            {active.questions[active.answers.length]}
            <textarea
              name="response"
              required
              minLength={10}
              maxLength={5000}
            />
          </label>
          <button className="button-primary" disabled={busy}>
            Submit answer
          </button>
        </form>
      )}
      <Alert message={error} />
      <Alert message={load.error} retry={load.reload} />
      {notice && (
        <p role="status" className="success">
          {notice}
        </p>
      )}
      {load.pending && <p role="status">Loading…</p>}
      {data && (
        <section className="panel workspace-panel">
          {page === "Question bank" && (
            <details>
              <summary>Add a question</summary>
              <QuestionEditor action={action} />
            </details>
          )}
          {page === "Progress" && <Progress data={data} onError={setError} />}
          {page === "Notifications" &&
            data.training?.map((t) => (
              <article className="workspace-record" key={t.id}>
                <b>Training assignment</b>
                <p>{t.title}</p>
                {t.status === "assigned" ? (
                  <button
                    className="button-primary"
                    disabled={busy}
                    onClick={() => action("/training/" + t.id, {}, "PATCH")}
                  >
                    Mark training complete
                  </button>
                ) : (
                  <p>Completed · self-reported</p>
                )}
              </article>
            ))}
          {key && records.length === 0 && !data.training?.length && (
            <p>
              {{
                plans: "Generate a roadmap to see weekly tasks here.",
                sessions:
                  "Your completed interviews and feedback will appear here.",
                drives: "No drives available.",
                notifications: "You are up to date.",
                applications: "No applications yet.",
              }[key] || "No saved entries yet."}
            </p>
          )}
          {records.map((r, i) => (
            <article className="workspace-record" key={r.id || r.version || i}>
              {key === "plans" && <Plan plan={r} action={action} />}
              {key === "drives" && (
                <>
                  <h3>
                    {r.title} · {r.company}
                  </h3>
                  <p>
                    {r.role} · Deadline {r.deadline} · {r.status}
                  </p>
                  <p>
                    Minimum CGPA {r.min_cgpa} · Maximum backlogs{" "}
                    {r.max_backlogs}
                  </p>
                  {r.source_url && (
                    <a href={r.source_url} target="_blank" rel="noreferrer">
                      View source
                    </a>
                  )}
                  {page === "Placement drives" ? (
                    <>
                      {checks[r.id]?.applied ? (
                        <b>Application submitted</b>
                      ) : (
                        <>
                          <button
                            className="button-secondary"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                const result = await api(
                                  "/drives/" + r.id + "/eligibility",
                                );
                                setChecks((c) => ({ ...c, [r.id]: result }));
                              })
                            }
                          >
                            Check eligibility
                          </button>
                          {checks[r.id] && (
                            <>
                              <b>{checks[r.id].status}</b>
                              <p>{checks[r.id].note}</p>
                              <div className="tags">
                                {checks[r.id].checks.map((c) => (
                                  <span
                                    key={c.criterion}
                                    className={c.met ? "" : "amber"}
                                  >
                                    {label(c.criterion)} ·{" "}
                                    {c.met == null
                                      ? "Unknown"
                                      : c.met
                                        ? "Met"
                                        : "Missing"}
                                  </span>
                                ))}
                              </div>
                              {checks[r.id].status === "Eligible" && (
                                <button
                                  className="button-primary"
                                  disabled={busy}
                                  onClick={() =>
                                    action("/drives/" + r.id + "/apply")
                                  }
                                >
                                  Apply
                                </button>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <details>
                      <summary>Edit drive</summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          action(
                            "/admin/drives/" + r.id,
                            Object.fromEntries(new FormData(e.currentTarget)),
                            "PATCH",
                          );
                        }}
                      >
                        <label>
                          Title
                          <input name="title" required defaultValue={r.title} />
                        </label>
                        <label>
                          Deadline
                          <input
                            name="deadline"
                            type="date"
                            required
                            defaultValue={r.deadline}
                          />
                        </label>
                        <label>
                          Status
                          <select name="status" defaultValue={r.status}>
                            <option>open</option>
                            <option>closed</option>
                          </select>
                        </label>
                        <button>Update drive</button>
                      </form>
                    </details>
                  )}
                </>
              )}
              {key === "applications" && (
                <>
                  <h3>
                    {r.title} · {r.company}
                  </h3>
                  {r.student && (
                    <b>
                      {r.student} · {r.user_id.slice(-6)}
                    </b>
                  )}
                  <b>{r.stage}</b>
                  <p>
                    {r.history
                      .map((h) => h.stage + " (" + when(h.at) + ")")
                      .join(" → ")}
                  </p>
                  {r.next_stages?.length > 0 && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        action(
                          "/admin/applications/" + r.id,
                          { stage: e.currentTarget.elements.stage.value },
                          "PATCH",
                        );
                      }}
                    >
                      <label>
                        Next stage
                        <select name="stage" defaultValue="" required>
                          <option value="" disabled>
                            Select stage
                          </option>
                          {r.next_stages.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                      <button className="button-primary" disabled={busy}>
                        Save stage
                      </button>
                    </form>
                  )}
                </>
              )}
              {key === "notifications" && (
                <>
                  <b>{r.message}</b>
                  <p>{when(r.created_at)}</p>
                  {!r.read_at && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        action("/notifications/" + r.id, {}, "PATCH")
                      }
                    >
                      Mark read
                    </button>
                  )}
                </>
              )}
              {key === "sessions" && (
                <>
                  <h3>
                    {r.role} · {r.kind}
                  </h3>
                  <p>
                    {r.difficulty} · {when(r.created_at)}
                  </p>
                  {r.status === "active" ? (
                    active?.id !== r.id && (
                      <button onClick={() => setActive(r)}>Continue</button>
                    )
                  ) : (
                    <>
                      <b>{r.summary}% keyword coverage</b>
                      {r.answers.map((a, n) => (
                        <div className="assignment" key={n}>
                          <b>{r.questions[n]}</b>
                          <p>{a.text}</p>
                          <p>
                            Reference topics ·{" "}
                            {a.feedback.reference_points.join(", ")}
                          </p>
                          <p>
                            Topics to revisit ·{" "}
                            {a.feedback.missing_topics.join(", ") ||
                              "All terms mentioned"}
                          </p>
                          <p>{a.feedback.tip}</p>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
              {key === "resources" && (
                <a href={r.url} target="_blank" rel="noreferrer">
                  {r.topic} · Learning resource
                </a>
              )}
              {key === "questions" && (
                <>
                  <b>{r.question}</b>
                  <p>
                    {r.category} · {r.difficulty} · Answer {r.options[r.answer]}
                  </p>
                  <p>{r.explanation}</p>
                </>
              )}
              {key === "versions" && (
                <>
                  <b>
                    {r.name} · {when(r.trained_at)}
                  </b>
                  <p>
                    {r.source} · {r.version}
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      action("/admin/model-versions/" + r.version + "/activate")
                    }
                  >
                    Activate version
                  </button>
                </>
              )}
            </article>
          ))}
        </section>
      )}
    </>
  );
}
function Plan({ plan, action }) {
  return (
    <>
      <h3>
        {plan.target_role} · {plan.duration} days
      </h3>
      <p>
        {plan.tasks.filter((t) => t.status === "complete").length}/
        {plan.tasks.length} tasks complete · self-reported
      </p>
      <p>
        Skills to practice · {plan.skill_gaps.join(", ") || "None identified"}
      </p>
      {plan.tasks.map((t) => (
        <div className="workspace-record" key={t.id}>
          <b>
            Week {t.week} · {t.hours} hours · {t.title}
          </b>
          <p>
            {t.exercise} {t.criterion}
          </p>
          <a href={t.resource} target="_blank" rel="noreferrer">
            Learning resource
          </a>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.target);
              action(
                "/career-plans/" + plan.id + "/tasks/" + t.id,
                {
                  status: t.status === "complete" ? "pending" : "complete",
                  evidence: fd.get("evidence"),
                },
                "PATCH",
              );
            }}
          >
            <input
              aria-label="Evidence link"
              name="evidence"
              type="url"
              placeholder="HTTPS evidence link"
              defaultValue={t.evidence}
            />
            <button>
              {t.status === "complete" ? "Reopen" : "Mark complete"}
            </button>
          </form>
        </div>
      ))}
    </>
  );
}

function QuestionEditor({ action }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        action("/admin/questions", {
          category: f.get("category"),
          difficulty: f.get("difficulty"),
          question: f.get("question"),
          options: [0, 1, 2, 3].map((i) => f.get("option" + i)),
          answer: Number(f.get("answer")),
          explanation: f.get("explanation"),
        });
      }}
    >
      <h3>Add a question</h3>
      <div className="workspace-grid">
        <label>
          Category
          <select name="category">
            {fields.category.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Difficulty
          <select name="difficulty">
            {fields.difficulty.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Question
          <input name="question" required />
        </label>
        {[0, 1, 2, 3].map((i) => (
          <label key={i}>
            Option {i + 1}
            <input name={"option" + i} required />
          </label>
        ))}
        <label>
          Correct option
          <select name="answer">
            {[0, 1, 2, 3].map((i) => (
              <option value={i} key={i}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          Explanation
          <input name="explanation" required />
        </label>
      </div>
      <button className="button-primary">Add question</button>
    </form>
  );
}

function Progress({ data, onError }) {
  const rows = [...(data.assessments || [])].reverse();
  return (
    <div className="tool-stack">
      <h2>Placement history</h2>
      {!rows.length ? (
        <p>Complete a placement check to start your history.</p>
      ) : (
        <div className="progress-history">
          {rows.map((r) => (
            <div key={r.id}>
              <span>
                {r.created_at?.slice(0, 10)} · {r.prediction} ·{" "}
                {r.model_version?.slice(0, 8) || "Legacy model"}{" "}
                {r.demo_model ? "· Synthetic demo" : ""}
              </span>
              <div className="history-bar">
                <i style={{ width: Math.round(r.probability * 100) + "%" }} />
              </div>
              <b>{Math.round(r.probability * 100)}%</b>
            </div>
          ))}
        </div>
      )}
      <h3>Learning progress</h3>
      {data.interviews
        .filter((i) => i.status === "complete")
        .map((i) => (
          <p key={i.id}>
            {when(i.created_at)} · {i.role} interview · {i.summary}% keyword
            coverage
          </p>
        ))}
      {(data.plans || []).map((p) => (
        <p key={p.id}>
          {p.target_role} ·{" "}
          {p.tasks.filter((t) => t.status === "complete").length}/
          {p.tasks.length} self-reported tasks
        </p>
      ))}
      {(data.tests || []).map((t) => (
        <p key={t.id}>
          {t.category} · {t.score}/{t.total}{" "}
          {t.profile_confirmed ? "· Added to profile" : ""}
        </p>
      ))}
      <p>
        {(data.interviews || []).filter((i) => i.status === "complete").length}{" "}
        interviews completed
      </p>
      <button
        className="button-primary"
        onClick={() =>
          download("/reports/readiness", "gradpath-readiness.pdf").catch((e) =>
            onError(e.message),
          )
        }
      >
        Download readiness report
      </button>
    </div>
  );
}
