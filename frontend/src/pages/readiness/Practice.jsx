import React, { useState } from "react";
import { CalendarDays, Code2 } from "lucide-react";
import {
  Alert,
  Heading,
  post,
  useAction,
  useLoad,
} from "../../components/WorkspaceTools";
import { Result, Select, Load, Panel } from "./ReadinessTools";

export function Coding() {
  const load = useLoad("/coding-practice"),
    action = useAction();
  const [language, setLanguage] = useState("Python"),
    [index, setIndex] = useState(0);
  const [choice, setChoice] = useState(""),
    [result, setResult] = useState(null);
  const items = load.data?.exercises?.[language] || [],
    q = items[index];
  function submit(e) {
    e.preventDefault();
    action.run(async () => {
      const result = await post("/coding-practice", {
        language,
        exercise: index,
        choice: Number(choice),
      });
      setResult(result);
      load.reload();
    });
  }
  return (
    <>
      <Heading title="Coding practice">
        Read short code examples and review the explanation.
      </Heading>
      <Panel title="Code reading" icon={Code2}>
        <Load load={load}>
          <p>Exercises use fixed answers. Submitted code is never executed.</p>
          <form onSubmit={submit}>
            <Select
              label="Language"
              value={language}
              values={load.data?.languages || []}
              onChange={(v) => {
                setLanguage(v);
                setIndex(0);
                setChoice("");
                setResult(null);
              }}
            />
            <label>
              Exercise
              <select
                value={index}
                onChange={(e) => {
                  setIndex(Number(e.target.value));
                  setChoice("");
                  setResult(null);
                }}
              >
                {items.map((_, i) => (
                  <option value={i} key={i}>
                    Exercise {i + 1}
                  </option>
                ))}
              </select>
            </label>
            {q && (
              <fieldset className="test-question">
                <legend>{q.question}</legend>
                {q.options.map((o, n) => (
                  <label className="answer" key={n}>
                    <input
                      type="radio"
                      required
                      name="choice"
                      checked={choice === String(n)}
                      onChange={() => setChoice(String(n))}
                    />
                    {o}
                  </label>
                ))}
              </fieldset>
            )}
            <Alert message={action.error} />
            <button
              className="button-primary"
              disabled={action.busy || choice === ""}
            >
              Check answer
            </button>
          </form>
          <Result>
            {result && (
              <>
                {result.correct ? "Correct" : "Review this answer"} ·{" "}
                {result.explanation}
              </>
            )}
          </Result>
          <h3>Recent practice</h3>
          {load.data?.history?.length ? (
            load.data.history.slice(0, 5).map((r) => (
              <p key={r.id}>
                {r.language} · Exercise {r.exercise + 1} ·{" "}
                {r.correct ? "Correct" : "Reviewed"}
              </p>
            ))
          ) : (
            <p>No saved exercises yet.</p>
          )}
        </Load>
      </Panel>
    </>
  );
}

export function Daily() {
  const load = useLoad("/daily-challenge"),
    action = useAction();
  const [choice, setChoice] = useState("");
  return (
    <>
      <Heading title="Daily challenge">
        One question per UTC day. Correct answers build your streak.
      </Heading>
      <Panel title="Today’s challenge" icon={CalendarDays}>
        <Load load={load}>
          <p>
            {load.data?.day} · Current streak {load.data?.streak} days
          </p>
          {load.data?.completed ? (
            <Result>
              {load.data.correct ? "Correct" : "Completed"} ·{" "}
              {load.data.explanation}
            </Result>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action.run(async () => {
                  await post("/daily-challenge", { choice: Number(choice) });
                  load.reload();
                  setChoice("");
                });
              }}
            >
              <fieldset className="test-question">
                <legend>{load.data?.question?.question}</legend>
                {load.data?.question?.options?.map((o, n) => (
                  <label className="answer" key={n}>
                    <input
                      type="radio"
                      required
                      name="daily"
                      checked={choice === String(n)}
                      onChange={() => setChoice(String(n))}
                    />
                    {o}
                  </label>
                ))}
              </fieldset>
              <button
                className="button-primary"
                disabled={action.busy || choice === ""}
              >
                Submit challenge
              </button>
            </form>
          )}
          <Alert message={action.error} />
        </Load>
      </Panel>
    </>
  );
}
