import React, { useEffect, useState } from "react";
import {
  AlarmClock,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  BookOpen,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  Alert,
  Heading,
  HistoryPanel,
  post,
  Segments,
  Title,
  useAction,
  useLoad,
  focusResult,
  when,
} from "../components/WorkspaceTools";
import { ProgressBar } from "../components/StudentMeters";

function Attempt({ attempt, onFinish, reset }) {
  const [answers, setAnswers] = useState({}),
    [now, tick] = useState(Date.now);
  const { run, busy, error } = useAction();
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(attempt.expires_at) - now) / 1000),
  );
  const total = attempt.questions.length,
    answered = Object.keys(answers).length;
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  function submit(e) {
    e.preventDefault();
    run(async () =>
      onFinish(
        await post("/assessments/" + attempt.id + "/submit", { answers }),
      ),
    );
  }
  return (
    <section className="panel tool-panel" tabIndex="-1" id="tool-result">
      <div className="tool-row">
        <Title icon={ClipboardCheck}>{attempt.category}</Title>
        <b
          className={"time-left " + (seconds < 30 ? "amber" : "")}
          role="timer"
        >
          <AlarmClock size={18} />
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </b>
      </div>
      {seconds ? (
        <>
          <p>
            {attempt.difficulty} · {answered} of {total} answered
          </p>
          <ProgressBar
            label="Questions answered"
            value={Math.round((100 * answered) / total)}
            tone="blue"
          />
          <form onSubmit={submit}>
            {attempt.questions.map((q, n) => (
              <fieldset className="test-question" key={q.id}>
                <legend>
                  {n + 1}. {q.question}
                </legend>
                {q.options.map((o, i) => (
                  <label className="answer" key={i}>
                    <input
                      name={"q" + q.id}
                      type="radio"
                      checked={answers[q.id] === i}
                      onChange={() => setAnswers((a) => ({ ...a, [q.id]: i }))}
                      required
                    />
                    <span>{o}</span>
                  </label>
                ))}
              </fieldset>
            ))}
            <Alert message={error} />
            <button
              className="button-primary"
              disabled={busy || answered !== total}
            >
              {busy ? "Grading…" : "Submit test"}
              <CheckCircle2 size={17} />
            </button>
          </form>
        </>
      ) : (
        <>
          <p role="alert">Time is up. This attempt was not scored.</p>
          <button className="button-secondary" onClick={reset}>
            Start again
          </button>
        </>
      )}
    </section>
  );
}

function Review({ result, onConfirm, reset }) {
  const { run, busy, error } = useAction();
  return (
    <section className="panel tool-panel" tabIndex="-1" id="tool-result">
      <div className="tool-row">
        <Title icon={ClipboardCheck}>Test results</Title>
        <button className="button-secondary" onClick={reset}>
          <RotateCcw size={16} />
          New test
        </button>
      </div>
      <p>
        {result.category} · {result.difficulty} · {when(result.completed_at)}
      </p>
      <div className="summary-box">
        <div className="tool-row">
          <b>
            {result.score} of {result.total} correct
          </b>
          <strong>{Math.round((100 * result.score) / result.total)}%</strong>
        </div>
        <ProgressBar
          label="Test score"
          value={Math.round((100 * result.score) / result.total)}
          tone="blue"
        />
      </div>
      {result.feedback.map((f, n) => (
        <div className={"evidence " + (f.correct ? "" : "missed")} key={n}>
          {f.correct ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
          <div>
            <b>
              {n + 1}. {f.question}
            </b>
            <p>
              {f.correct
                ? "Correct"
                : f.selected
                  ? "Your answer was " + f.selected
                  : "Incorrect"}{" "}
              · Answer <b>{f.answer}</b>
            </p>
            <p>{f.explanation}</p>
          </div>
        </div>
      ))}
      <p>
        Your test history is saved automatically. Adding this score to your
        profile leaves placement estimates unchanged.
      </p>
      <Alert message={error} />
      {result.profile_confirmed ? (
        <b className="success" role="status">
          Score added to profile history
        </b>
      ) : (
        <button
          className="button-primary"
          disabled={busy}
          onClick={() =>
            run(async () =>
              onConfirm(await post("/assessments/" + result.id + "/confirm")),
            )
          }
        >
          Add score to profile
        </button>
      )}
    </section>
  );
}

export default function SkillTests() {
  const catalog = useLoad("/assessments/catalog"),
    history = useLoad("/assessments/history");
  const [category, setCategory] = useState("Quantitative"),
    [difficulty, setDifficulty] = useState("Easy"),
    [count, setCount] = useState(2),
    [current, setCurrent] = useState(null);
  const { busy, error, run, setError } = useAction();
  const categories = catalog.data?.categories || {},
    available = Math.min(10, categories[category]?.[difficulty] || 0),
    size = Math.min(count, available);
  useEffect(() => {
    const topics = catalog.data?.categories;
    if (!topics) return;
    const topic = topics[category] ? category : Object.keys(topics)[0];
    if (!topic) return;
    if (topic !== category) setCategory(topic);
    if (!topics[topic][difficulty])
      setDifficulty(Object.keys(topics[topic])[0]);
  }, [catalog.data, category, difficulty]);
  function chooseCategory(topic) {
    setCategory(topic);
    const levels = Object.keys(categories[topic] || {});
    if (!levels.includes(difficulty)) setDifficulty(levels[0] || "Easy");
  }
  function show(value) {
    setCurrent(value);
    setError("");
    focusResult();
  }
  function finish(value) {
    show(value);
    history.reload();
  }
  function start(e) {
    e.preventDefault();
    run(async () =>
      show(
        await post("/assessments/start", { category, difficulty, count: size }),
      ),
    );
  }
  const active = current?.status === "active";
  return (
    <>
      <Heading title="Skill tests" section="Practice">
        Choose a topic, take a timed test and review each answer with an
        explanation.
      </Heading>
      <div className="tool-layout">
        {active ? (
          <Attempt
            key={current.id}
            attempt={current}
            reset={() => show(null)}
            onFinish={finish}
          />
        ) : current ? (
          <Review
            result={current}
            onConfirm={finish}
            reset={() => show(null)}
          />
        ) : (
          <form
            className="panel tool-panel"
            tabIndex="-1"
            id="tool-result"
            onSubmit={start}
          >
            <Title icon={ClipboardCheck}>Build a practice test</Title>
            <Alert message={catalog.error} retry={catalog.reload} />
            {catalog.pending ? (
              <p role="status">Loading topics…</p>
            ) : (
              catalog.data && (
                <>
                  <fieldset className="topics">
                    <legend>Topic</legend>
                    {["Aptitude", "Technical"].map((name, i) => (
                      <div key={name}>
                        <small>{name}</small>
                        <div className="topic-grid">
                          {Object.keys(categories)
                            .filter(
                              (k) =>
                                (catalog.data?.groups?.[k] ||
                                  ([
                                    "Quantitative",
                                    "Logical",
                                    "Verbal",
                                  ].includes(k)
                                    ? "Aptitude"
                                    : "Technical")) === name,
                            )
                            .map((k) => (
                              <label key={k}>
                                <input
                                  type="radio"
                                  name="topic"
                                  checked={category === k}
                                  onChange={() => chooseCategory(k)}
                                />
                                {k}
                              </label>
                            ))}
                        </div>
                      </div>
                    ))}
                  </fieldset>
                  <div className="tool-fields">
                    <div>
                      <b>Difficulty</b>
                      <Segments
                        options={Object.keys(categories[category] || {})}
                        value={difficulty}
                        onChange={setDifficulty}
                        label="Difficulty"
                      />
                    </div>
                    <label>
                      Questions
                      <select
                        value={size}
                        onChange={(e) => setCount(Number(e.target.value))}
                      >
                        {Array.from({ length: available }, (_, i) => (
                          <option key={i} value={i + 1}>
                            {i + 1} {i ? "questions" : "question"}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="test-summary">
                    <Clock3 size={19} />
                    <b>{size * 2} min</b>
                    <span>2 minutes per question</span>
                  </div>
                  <Alert message={error} />
                  <button className="button-primary" disabled={busy || !size}>
                    {busy ? "Starting…" : "Start test"}
                    <ArrowRight size={17} />
                  </button>
                </>
              )
            )}
          </form>
        )}
        <aside className="tool-stack">
          <section className="panel tool-panel">
            <Title icon={BookOpen}>Practice guide</Title>
            <p>
              Answer every question and submit before time runs out. Leaving the
              test ends this attempt.
            </p>
            <p>
              Review the explanations and retry a topic to practice. Questions
              may repeat in small sets.
            </p>
          </section>
          {!active && (
            <HistoryPanel
              title="Recent attempts"
              load={history}
              rows={history.data?.attempts}
              open={show}
              describe={(r) => (
                <b>
                  {r.category} · {r.score}/{r.total} correct
                </b>
              )}
              empty="Completed tests and answer reviews will appear here."
            />
          )}
        </aside>
      </div>
    </>
  );
}
