import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  History,
  MessageSquare,
  RotateCcw,
} from "lucide-react";
import {
  Alert,
  Heading,
  Title,
  post,
  useAction,
  useLoad,
  when,
  focusResult,
} from "../components/WorkspaceTools";

const types = { technical: "Technical", HR: "HR", project: "Project-based" };
const roles = [
  "Frontend developer",
  "Backend developer",
  "Data analyst",
  "ML engineer",
  "Full stack developer",
];
const defaults = {
  role: roles[0],
  kind: "technical",
  difficulty: "Easy",
  count: 1,
};

function text(value, fallback = "") {
  return typeof value === "string" && value.trim() ? value : fallback;
}
function terms(values) {
  return Array.isArray(values)
    ? values.filter((value) => text(value)).join(", ")
    : "";
}
function readable(session) {
  return Boolean(
    text(session?.id) &&
    Array.isArray(session.questions) &&
    session.questions.length &&
    session.questions.every((q) => text(q)) &&
    Array.isArray(session.answers) &&
    ((session.status === "active" &&
      session.answers.length < session.questions.length) ||
      (session.status === "complete" &&
        session.answers.length === session.questions.length)),
  );
}
function description(session) {
  return [
    text(session.role, "Practice interview"),
    text(types[session.kind], text(session.kind)),
    text(session.difficulty),
  ]
    .filter(Boolean)
    .join(" · ");
}

function InterviewHistory({ load, onSelect }) {
  const rows = load.data?.sessions;
  return (
    <aside className="panel tool-panel">
      <Title icon={History}>Interview history</Title>
      {load.pending ? (
        <p role="status">Loading saved interviews…</p>
      ) : load.error || !Array.isArray(rows) ? (
        <Alert
          message={load.error || "Saved interviews could not be read."}
          retry={load.reload}
        />
      ) : !rows.length ? (
        <p>
          Submitted answers are saved automatically. Return here to continue a
          session or review feedback.
        </p>
      ) : (
        rows.map((row, index) => {
          if (!readable(row))
            return (
              <p key={index}>
                Incomplete session · This record cannot be reopened. Start a new
                interview above.
              </p>
            );
          const active = row.status === "active";
          return (
            <button
              className="history-item"
              key={row.id}
              onClick={() => onSelect(row)}
            >
              <span>
                <b>
                  {active ? "Continue" : "Review"} · {description(row)}
                </b>
                <small>
                  {when(text(row.created_at))} · {row.answers.length} of{" "}
                  {row.questions.length} answered
                </small>
              </span>
              <ArrowRight size={17} />
            </button>
          );
        })
      )}
    </aside>
  );
}

function Review({ session, back }) {
  return (
    <section className="panel tool-panel" tabIndex="-1" id="tool-result">
      <Title icon={CheckCircle2}>Interview complete</Title>
      <p>{description(session)}</p>
      <div className="summary-box">
        <b>Practice feedback</b>
        <p>
          This is a text-matching heuristic. It cannot determine correctness,
          detect all contradictions or predict placement.
        </p>
      </div>
      {session.answers.map((answer, index) => {
        const feedback = answer?.feedback;
        const reference = terms(feedback?.reference_points);
        return (
          <article className="assignment" key={index}>
            <h3>
              {index + 1}. {session.questions[index]}
            </h3>
            <p>
              {text(answer?.text, text(answer, "Saved answer unavailable."))}
            </p>
            {reference ? (
              <>
                <p>
                  <b>Reference topics</b> · {reference}
                </p>
                <p>
                  Topics to revisit ·{" "}
                  {terms(feedback?.missing_topics) ||
                    (Array.isArray(feedback?.missing_topics)
                      ? "All terms mentioned"
                      : "Unavailable")}
                </p>
              </>
            ) : (
              <p>Detailed feedback is unavailable for this answer.</p>
            )}
            {text(feedback?.tip) && <p>{feedback.tip}</p>}
            {text(feedback?.example_answer) && (
              <details>
                <summary>Example practice answer</summary>
                <p>{feedback.example_answer}</p>
              </details>
            )}
            {text(feedback?.method) && <p>Method · {feedback.method}</p>}
            {feedback?.coverage == null && (
              <p>Topic coverage withheld for this answer.</p>
            )}
            {Array.isArray(feedback?.review_flags) &&
              feedback.review_flags.length > 0 && (
                <div className="prediction-notice">
                  <span>
                    <b>Review flags</b>
                    <ul>
                      {feedback.review_flags.map((flag) => (
                        <li key={flag}>{flag}</li>
                      ))}
                    </ul>
                  </span>
                </div>
              )}
            <p>
              Text cues are limited and can miss contradictions or be influenced
              by repeated keywords.
            </p>
          </article>
        );
      })}
      <button type="button" className="button-secondary" onClick={back}>
        <RotateCcw size={16} />
        New interview
      </button>
    </section>
  );
}

export default function MockInterviews() {
  const history = useLoad("/interviews");
  const [selected, setSelected] = useState(null);
  const [settings, setSettings] = useState(defaults);
  const [draft, setDraft] = useState("");
  const { busy, error, run, setError } = useAction();
  const active = selected?.status === "active";
  function select(session) {
    setSelected(session);
    setDraft("");
    setError("");
    focusResult();
  }
  function submit(e) {
    e.preventDefault();
    if (active && draft.trim().length < 10) {
      setError("Write at least 10 characters before submitting.");
      return;
    }
    run(async () => {
      const result = active
        ? await post("/interviews/" + selected.id + "/answers", {
            answer: draft.trim(),
            question_index: selected.answers.length,
          })
        : await post("/interviews", settings);
      if (!readable(result))
        throw Error(
          "The interview response was incomplete. Reopen your session from history.",
        );
      select(result);
      if (result.status === "complete") history.reload();
    });
  }
  function field(name, label, options) {
    return (
      <label>
        {label}
        <select
          name={name}
          value={settings[name]}
          disabled={busy}
          onChange={(e) =>
            setSettings({
              ...settings,
              [name]:
                name === "count" ? Number(e.target.value) : e.target.value,
            })
          }
        >
          {options.map((v) => (
            <option value={v} key={v}>
              {name === "kind" ? types[v] : v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <Heading title="Mock interviews" section="Interview practice">
        Practice one question at a time and review feedback after your final
        answer.
      </Heading>
      <div className="tool-layout">
        {selected?.status === "complete" ? (
          <Review session={selected} back={() => select(null)} />
        ) : (
          <form
            className="panel tool-panel"
            id="tool-result"
            tabIndex="-1"
            onSubmit={submit}
          >
            {active ? (
              <>
                <Title icon={MessageSquare}>
                  Question {selected.answers.length + 1} of{" "}
                  {selected.questions.length}
                </Title>
                <p>{description(selected)}</p>
                <label>
                  {selected.questions[selected.answers.length]}
                  <textarea
                    name="response"
                    key={selected.answers.length}
                    rows={6}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={5000}
                    required
                    disabled={busy}
                    placeholder="Write your answer here"
                    aria-describedby="answer-length"
                  />
                </label>
                <small id="answer-length">
                  At least 10 characters · {draft.trim().length} / 5000
                </small>
              </>
            ) : (
              <>
                <Title icon={MessageSquare}>Interview settings</Title>
                <div className="tool-fields">
                  {field("role", "Target role", roles)}
                  {field("kind", "Interview type", Object.keys(types))}
                  {field("difficulty", "Difficulty", ["Easy", "Medium"])}
                  {field("count", "Questions", [1, 2, 3])}
                </div>
              </>
            )}
            <Alert message={error} />
            <div className="workspace-actions">
              <button className="button-primary" disabled={busy}>
                {busy
                  ? "Saving…"
                  : active
                    ? "Submit answer"
                    : "Start interview"}
                <ArrowRight size={17} />
              </button>
              {active && (
                <button
                  className="button-secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    select(null);
                    history.reload();
                  }}
                >
                  Return to setup
                </button>
              )}
            </div>
          </form>
        )}
        {active ? (
          <aside className="panel tool-panel">
            <Title icon={History}>Your progress</Title>
            <b>
              {selected.answers.length} of {selected.questions.length} answers
              saved
            </b>
            <p>
              Submit your answer before leaving. You can continue saved sessions
              from Interview history.
            </p>
          </aside>
        ) : (
          <InterviewHistory
            load={history}
            onSelect={(row) => {
              if (!busy) select(row);
            }}
          />
        )}
      </div>
    </>
  );
}
