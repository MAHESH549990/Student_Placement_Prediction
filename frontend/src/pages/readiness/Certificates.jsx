import React, { useState } from "react";
import { Award, FolderCheck, ShieldCheck } from "lucide-react";
import {
  Alert,
  Heading,
  post,
  useAction,
  useLoad,
} from "../../components/WorkspaceTools";
import { Result, Select, Load, Panel, notice } from "./ReadinessTools";

export function Certificates() {
  const load = useLoad("/certificates"),
    action = useAction(),
    verifyAction = useAction();
  const [topic, setTopic] = useState(""),
    [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({}),
    [result, setResult] = useState(null);
  const [code, setCode] = useState(""),
    [holder, setHolder] = useState(""),
    [verification, setVerification] = useState(null);
  const start = (e) => {
    e.preventDefault();
    action.run(async () => {
      const next = await post("/certificates/start", {
        topic: topic || load.data.topics[0],
      });
      setAttempt(next);
      setAnswers({});
      setResult(null);
    });
  };
  const finish = (e) => {
    e.preventDefault();
    action.run(async () => {
      const next = await post("/certificates/" + attempt.id + "/submit", {
        answers,
      });
      setResult(next);
      setAttempt(null);
      load.reload();
    });
  };
  const recover = (id) =>
    action.run(async () => {
      const next = await post("/certificates/" + id + "/recover");
      setResult(next);
      load.reload();
    });
  const verify = (e) => {
    e.preventDefault();
    setVerification(null);
    verifyAction.run(async () =>
      setVerification(
        await post("/certificates/verify", { code: code.trim(), holder }),
      ),
    );
  };
  return (
    <>
      <Heading title="Skill certificates">
        Complete a fixed assessment and verify an issued record.
      </Heading>
      <div className="tool-layout">
        <Panel title="Certificate assessment" icon={Award}>
          <p>{notice}</p>
          <Alert message={action.error} />
          <Load load={load}>
            {attempt ? (
              <form onSubmit={finish}>
                <p>
                  Answer all 10 questions before the deadline. Passing requires
                  8 correct answers.
                </p>
                <p>
                  Expires {new Date(attempt.expires_at).toLocaleTimeString()}.
                </p>
                {attempt.questions.map((q, i) => (
                  <fieldset className="test-question" key={q.id}>
                    <legend>
                      {i + 1}. {q.question}
                    </legend>
                    {q.options.map((option, n) => (
                      <label className="answer" key={n}>
                        <input
                          type="radio"
                          required
                          name={q.id}
                          checked={answers[q.id] === n}
                          onChange={() =>
                            setAnswers((a) => ({ ...a, [q.id]: n }))
                          }
                        />
                        {option}
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button
                  className="button-primary"
                  disabled={action.busy || Object.keys(answers).length !== 10}
                >
                  Submit assessment
                </button>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => setAttempt(null)}
                >
                  Leave assessment
                </button>
              </form>
            ) : (
              <form onSubmit={start}>
                <Select
                  label="Assessment topic"
                  value={topic || load.data?.topics?.[0] || ""}
                  values={load.data?.topics || []}
                  onChange={setTopic}
                />
                <p>10 questions · 20 minutes · 80% to pass</p>
                <button
                  className="button-primary"
                  disabled={action.busy || !load.data?.topics?.length}
                >
                  Start certificate assessment
                </button>
              </form>
            )}
          </Load>
          <Result>
            {result && (
              <>
                Score {result.score}/{result.total} ·{" "}
                {result.passed ? "Passed" : "Not passed"}
                {result.certificate && (
                  <p>
                    Record code · <code>{result.certificate.public_code}</code>
                  </p>
                )}
              </>
            )}
          </Result>
        </Panel>
        <div className="tool-stack">
          <Panel title="Your records" icon={FolderCheck}>
            <Load load={load}>
              {load.data?.records?.length ? (
                load.data.records.map((r) => (
                  <article className="workspace-record" key={r.public_code}>
                    <b>{r.topic}</b>
                    <p>{new Date(r.issued_at).toLocaleDateString()}</p>
                    <code>{r.public_code}</code>
                  </article>
                ))
              ) : (
                <p>No certificate records yet.</p>
              )}
              {load.data?.recoverable?.length > 0 && (
                <details>
                  <summary>Recover a passing assessment</summary>
                  {load.data.recoverable.map((r) => (
                    <button
                      key={r.id}
                      className="button-secondary"
                      disabled={action.busy}
                      onClick={() => recover(r.id)}
                    >
                      Recover {r.topic}
                    </button>
                  ))}
                </details>
              )}
            </Load>
          </Panel>
          <Panel title="Verify a record" icon={ShieldCheck}>
            <form onSubmit={verify}>
              <p>
                Enter the code and the claimed holder’s name. Matching reveals
                the topic and date only.
              </p>
              <label>
                Record code
                <input
                  required
                  maxLength={32}
                  value={code}
                  disabled={verifyAction.busy}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setVerification(null);
                    verifyAction.setError("");
                  }}
                />
              </label>
              <label>
                Claimed holder name
                <input
                  required
                  maxLength={100}
                  value={holder}
                  disabled={verifyAction.busy}
                  onChange={(e) => {
                    setHolder(e.target.value);
                    setVerification(null);
                    verifyAction.setError("");
                  }}
                />
              </label>
              <Alert message={verifyAction.error} />
              <button className="button-secondary" disabled={verifyAction.busy}>
                Verify record
              </button>
            </form>
            <Result>
              {verification &&
                (verification.match ? (
                  <>
                    Match · {verification.topic} ·{" "}
                    {new Date(verification.issued_at).toLocaleDateString()}
                    <p>{verification.notice}</p>
                  </>
                ) : (
                  "No matching record found."
                ))}
            </Result>
          </Panel>
        </div>
      </div>
    </>
  );
}
