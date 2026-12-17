import React, { useState } from "react";
import {
  ArrowRight,
  BrainCircuit,
  ChevronDown,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api";
import { asPercent, ProgressBar } from "../components/StudentMeters";

const skills = [
  "Python",
  "Java",
  "JavaScript",
  "SQL",
  "C++",
  "Data Science",
  "Cybersecurity",
  "HTML",
  "CSS",
  "React",
];
const degrees = [
  "Computer Science",
  "Information Technology",
  "Electronics",
  "Mechanical",
  "Business",
  "Business Analytics",
  "Other",
];
const academic = [
  ["cgpa", "Cumulative CGPA", "0–10", "0.01", 10],
  ["tenth_percentage", "10th marks", "%", "0.01", 100],
  ["twelfth_percentage", "12th marks", "%", "0.01", 100],
];
const experience = [
  ["projects", "Completed projects", "count", "1", 100],
  ["internships", "Internships", "count", "1", 100],
  ["backlogs", "Active backlogs", "count", "1", 100],
];
const blank = () =>
  Object.fromEntries(
    [...academic, ...experience]
      .map(([k]) => [k, ""])
      .concat([
        ["technical_skills", ""],
        ["degree", ""],
      ]),
  );

export default function PlacementCheck({
  onSaved,
  setPage,
  returnDrive,
  onReturn,
}) {
  const [form, setForm] = useState(blank),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [showRate, setShowRate] = useState(false);
  const estimate = asPercent(result?.probability);
  const rate = asPercent(result?.training_rate);
  const put = (key, value) => {
    setResult(null);
    setForm((f) => ({ ...f, [key]: value }));
  };
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const out = await api("/students", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setResult(out.student);
      setShowRate(false);
      onSaved?.();
      if (window.innerWidth <= 1160)
        requestAnimationFrame(() =>
          document.querySelector(".estimate-panel")?.focus(),
        );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const numbers = (rows) =>
    rows.map(([key, name, hint, step, max]) => (
      <label className="input-field" key={key}>
        <span>
          {name}
          <small>{hint}</small>
        </span>
        <input
          required
          type="number"
          min="0"
          max={max}
          step={step}
          value={form[key]}
          onChange={(e) => put(key, e.target.value)}
          placeholder="Enter value"
        />
      </label>
    ));
  const select = (key, name, options) => (
    <label className="input-field">
      <span>{name}</span>
      <select
        required
        value={form[key]}
        onChange={(e) => put(key, e.target.value)}
      >
        <option value="">Select {name.toLowerCase()}</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">STUDENT ASSESSMENT</span>
          <h1>Placement check</h1>
          <p>Enter your academic record and experience for a model estimate.</p>
        </div>
      </div>
      {returnDrive && (
        <div className="notice">
          <ShieldCheck size={18} />
          <span>
            <b>
              {returnDrive.title} · {returnDrive.company}
            </b>{" "}
            Select Get estimate to save your details. Only your CGPA and active
            backlogs count toward eligibility.
          </span>
          <button onClick={onReturn}>Back to drives</button>
        </div>
      )}
      <div className="check-layout">
        <section className="panel check-form">
          <div className="form-title">
            <span>
              <BrainCircuit size={22} />
            </span>
            <div>
              <h2>Your student profile</h2>
              <p>Use your actual scores and completed work.</p>
            </div>
          </div>
          <form onSubmit={submit}>
            <fieldset disabled={busy} className="placement-fields">
              <h3 className="section-label">
                <GraduationCap size={18} /> Academic details
              </h3>
              <div className="form-grid">
                {numbers(academic)}
                {select("degree", "Degree program", degrees)}
              </div>
              <h3 className="section-label">Skills and experience</h3>
              <div className="form-grid">
                {select("technical_skills", "Primary skill", skills)}
                {numbers(experience)}
              </div>
              {error && (
                <p className="inline-error" role="alert">
                  {error}
                </p>
              )}
              <div className="form-actions">
                <span>
                  <ShieldCheck size={17} /> Your record is private to you and
                  authorized officers.
                </span>
                <button className="button-primary" disabled={busy}>
                  {busy ? "Assessing…" : "Get estimate"}{" "}
                  <ArrowRight size={17} />
                </button>
              </div>
            </fieldset>
          </form>
        </section>
        <aside
          className="panel estimate-panel"
          tabIndex="-1"
          aria-live="polite"
        >
          {result ? (
            <>
              <span className="eyebrow">
                {result.demo_model ? "SYNTHETIC DEMO" : "YOUR ESTIMATE"}
              </span>
              <h2>{result.prediction}</h2>
              {returnDrive && (
                <button className="button-primary" onClick={onReturn}>
                  Recheck eligibility at {returnDrive.company}{" "}
                  <ArrowRight size={17} />
                </button>
              )}
              <div className="estimate-score">
                <span>Model estimate</span>
                <b>{estimate == null ? "—" : estimate.toFixed(1) + "%"}</b>
              </div>
              <ProgressBar
                label="Placement estimate"
                value={estimate}
                marker={rate}
              />
              {rate != null && estimate != null && (
                <div className="rate-comparison">
                  <button
                    type="button"
                    aria-expanded={showRate}
                    onClick={() => setShowRate(!showRate)}
                  >
                    <span>Training placement rate · {rate.toFixed(1)}%</span>
                    <ChevronDown size={17} />
                  </button>
                  {showRate && (
                    <p>
                      The marker shows the share of training records labeled
                      placed.{" "}
                      {rate === estimate
                        ? "Your estimate matches that rate."
                        : `Your estimate is ${Math.abs(estimate - rate).toFixed(1)} percentage points ${estimate > rate ? "above" : "below"} it.`}
                    </p>
                  )}
                </div>
              )}
              {result.demo_model && (
                <p className="model-warning">
                  This is a demonstration with simulated data. Your real
                  placement chances are unknown.
                </p>
              )}
              {result.warnings?.map((w) => (
                <p className="model-warning" key={w}>
                  {w}
                </p>
              ))}
              <p>
                {result.model} · Version {result.model_version.slice(0, 8)} ·{" "}
                {new Date(result.created_at).toLocaleDateString()}
              </p>
              <div className="model-caption">
                {result.data_source || "Source unavailable"}
              </div>
              <details>
                <summary>Explain my result</summary>
                {result.explanation ? (
                  <>
                    <p>
                      The model averaged{" "}
                      {(result.explanation.baseline * 100).toFixed(1)}% on a
                      sample of training profiles. These numbers show how your
                      inputs shift that estimate in percentage points (pp). They
                      describe associations and cannot establish cause.
                    </p>
                    {Object.entries(result.explanation.contributions)
                      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
                      .map(([k, v]) => (
                        <div className="estimate-line" key={k}>
                          <span>
                            {k === "cgpa" ? "CGPA" : k.replaceAll("_", " ")}
                          </span>
                          <b>
                            {v >= 0.0005 ? "+" : ""}
                            {(v * 100).toFixed(1)} pp
                          </b>
                        </div>
                      ))}
                  </>
                ) : (
                  <p>Explanation unavailable for this model.</p>
                )}
              </details>
              <div className="result-tips">
                {(result.recommendations || []).slice(0, 2).map((tip, i) => (
                  <div className="result-tip" key={tip.title}>
                    <span>0{i + 1}</span>
                    <div>
                      <b>{tip.title}</b>
                      <small>{tip.detail}</small>
                    </div>
                  </div>
                ))}
              </div>
              <div className="workspace-actions">
                <button
                  className="button-primary"
                  onClick={() => setPage("Career roadmap")}
                >
                  Career roadmap
                </button>
                <button
                  className="button-secondary"
                  onClick={() => {
                    setForm(blank());
                    setResult(null);
                  }}
                >
                  Check again
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow">PLACEMENT ESTIMATE</span>
              <h2>Your profile summary</h2>
              <p>
                Complete the form to see your estimate, its contributing factors
                and suggested next steps.
              </p>
              <button
                className="button-secondary"
                onClick={() => setPage("Skill tests")}
              >
                Practice with skill tests
              </button>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
