import React, { useState } from "react";
import {
  Users,
  ClipboardCheck,
  BriefcaseBusiness,
  CheckCircle2,
  ChartNoAxesColumn,
  GraduationCap,
  ListChecks,
  Send,
} from "lucide-react";
import StatCard from "../components/StatCard";
import {
  Heading,
  Title,
  Alert,
  Meter,
  useLoad,
  useAction,
  post,
  when,
} from "../components/WorkspaceTools";

const stages = [
  "Applied",
  "Shortlisted",
  "Interviewed",
  "Offer Received",
  "Placed",
  "Rejected",
  "Withdrawn",
];
function Bar({ name, amount, total, ratio = false }) {
  return (
    <div className="data-bar">
      <div className="tool-row">
        <span>{name}</span>
        <b>
          {amount}
          {ratio ? " of " + total : ""}
        </b>
      </div>
      <Meter value={total ? (100 * amount) / total : 0} />
    </div>
  );
}

export default function Training() {
  const analytics = useLoad("/admin/analytics"),
    training = useLoad("/admin/training");
  const { busy, error, run } = useAction();
  const [notice, setNotice] = useState(""),
    [filter, setFilter] = useState("all");
  const data = analytics.data;
  const people = new Map(data?.students?.map((s) => [s.id, s]));
  const tasks = training.data?.tasks || [];
  const shown = tasks.filter((t) => filter === "all" || filter === t.status);
  function assign(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setNotice("");
    run(async () => {
      await post("/admin/training", values);
      setNotice(
        "Training assigned to " + people.get(values.user_id).name + ".",
      );
      form.reset();
      setFilter("all");
      training.reload();
      analytics.reload();
    });
  }
  return (
    <>
      <Heading title="Training & skill gaps" section="Placement office">
        Identify areas for practice, assign training and review student
        progress.
      </Heading>
      <Alert message={analytics.error} retry={analytics.reload} />
      {analytics.pending && <p role="status">Loading student progress…</p>}
      {data && (
        <div className="tool-stack">
          <div className="stats-grid">
            <StatCard
              label="Unique students"
              value={data.unique_students}
              detail={
                data.predictions +
                " saved placement check" +
                (data.predictions === 1 ? "" : "s")
              }
              icon={Users}
              tone="blue"
            />
            <StatCard
              label="Training tasks"
              value={data.training_tasks}
              detail={data.completed_tasks + " marked complete"}
              icon={ClipboardCheck}
            />
            <StatCard
              label="Applications"
              value={data.applications}
              detail="Across placement drives"
              icon={BriefcaseBusiness}
              tone="gold"
            />
            <StatCard
              label="Verified placements"
              value={data.verified_placed}
              detail={
                data.verified_rate == null
                  ? "No final decisions"
                  : Math.round(data.verified_rate * 100) +
                    "% of " +
                    data.verified_decided_students +
                    " students with decisions"
              }
              icon={CheckCircle2}
              tone="purple"
            />
          </div>
          {data.predictions >= data.record_limit && (
            <p>Showing the latest {data.record_limit} assessments.</p>
          )}
          <div className="training-grid">
            <section className="panel tool-panel">
              <Title icon={ChartNoAxesColumn}>Areas for practice</Title>
              <p>
                Each student counts once per row. We use their latest placement
                check and latest confirmed test per topic. Missing scores are
                excluded.
              </p>
              {Object.entries(data.skill_gaps).map(([k, n]) => (
                <Bar
                  key={k}
                  name={k}
                  amount={n}
                  total={data.assessed?.[k] ?? data.unique_students}
                  ratio
                />
              ))}
              {!Object.keys(data.skill_gaps).length && (
                <p>Student assessments will appear here once submitted.</p>
              )}
            </section>
            <section className="panel tool-panel">
              <Title icon={GraduationCap}>Assign training</Title>
              <form onSubmit={assign}>
                <label>
                  Student
                  <select
                    required
                    name="user_id"
                    defaultValue=""
                    disabled={!people.size}
                  >
                    <option value="" disabled>
                      Select a student
                    </option>
                    {Array.from(people.values()).map((s) => (
                      <option value={s.id} key={s.id}>
                        {s.name} · {s.degree} · {s.id.slice(-6)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Training task
                  <textarea
                    required
                    name="title"
                    maxLength={200}
                    placeholder="Describe a specific exercise and what to submit"
                  />
                </label>
                <Alert message={error} />
                <button
                  className="button-primary"
                  disabled={busy || !people.size}
                >
                  <Send size={16} />
                  {busy ? "Assigning…" : "Assign training"}
                </button>
                {notice && (
                  <span className="success" role="status">
                    {notice}
                  </span>
                )}
                <p>
                  {people.size
                    ? "The student can open the header bell to see and complete this task."
                    : "Students are available after their first placement check."}
                </p>
              </form>
            </section>
            <section className="panel tool-panel">
              <Title icon={BriefcaseBusiness}>Application stages</Title>
              <p>
                Current stage per application. Verified placement rate uses
                students with a Placed or Rejected outcome.
              </p>
              {stages.map((k) => (
                <Bar
                  key={k}
                  name={k}
                  amount={data.funnel[k]}
                  total={data.applications}
                />
              ))}
            </section>
            <section className="panel tool-panel">
              <Title icon={ListChecks}>Training progress</Title>
              <label>
                Task status
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All tasks</option>
                  <option value="assigned">Assigned</option>
                  <option value="self-reported complete">
                    Completed by student
                  </option>
                </select>
              </label>
              <Alert message={training.error} retry={training.reload} />
              {training.pending ? (
                <p>Loading tasks…</p>
              ) : !training.error && !shown.length ? (
                <p>
                  {tasks.length
                    ? "No tasks match this status."
                    : "No training assigned yet."}
                </p>
              ) : (
                shown.map((t) => (
                  <article className="assignment" key={t.id}>
                    <b>
                      {people.get(t.user_id)?.name || "Student"} ·{" "}
                      {when(t.created_at)}
                    </b>
                    <p>{t.title}</p>
                    <span
                      className={t.status === "assigned" ? "amber" : "success"}
                    >
                      {t.status === "assigned"
                        ? "Assigned"
                        : "Completed · self-reported"}
                    </span>
                  </article>
                ))
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
