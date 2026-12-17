import React, { useState, useRef } from "react";
import {
  FileUp,
  FileText,
  ScanText,
  CheckCircle2,
  MinusCircle,
  ShieldCheck,
  Target,
  X,
  ArrowRight,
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

function Report({ report, save, back }) {
  const { run, busy, error } = useAction();
  const found = report.requirements.filter((r) => r.matched);
  const missing = report.requirements.filter((r) => !r.matched);
  function correct(e) {
    e.preventDefault();
    const profile = Object.fromEntries(
      [...new FormData(e.currentTarget)].map(([k, v]) => [
        k,
        v
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      ]),
    );
    run(async () =>
      save(await post("/resume-reports/" + report.id, { profile }, "PATCH")),
    );
  }
  return (
    <section className="panel tool-panel" id="tool-result" tabIndex="-1">
      <div className="tool-row">
        <Title icon={ScanText}>Resume report</Title>
        <button className="button-secondary" onClick={back}>
          New analysis
        </button>
      </div>
      <p>
        {report.role || "Job description"} · {when(report.created_at)}
      </p>
      <div className="summary-box">
        <div className="tool-row">
          <b>Requirement coverage</b>
          <strong>{report.match_percent}%</strong>
        </div>
        <ProgressBar
          label="Requirement coverage"
          value={report.match_percent}
        />
        <p>
          {found.length} of {report.requirements.length} catalog skills matched.
          This measures keyword coverage only. It cannot predict a hiring
          decision.
        </p>
      </div>
      {report.profile_self_corrected && (
        <p role="status">Includes your saved corrections.</p>
      )}
      <h3>Matching evidence</h3>
      {found.length ? (
        found.map((r) => (
          <div className="evidence" key={r.skill}>
            <CheckCircle2 size={19} />
            <div>
              <b>{r.skill}</b>
              <p>{r.evidence || "Matched term"}</p>
            </div>
          </div>
        ))
      ) : (
        <p>No matching terms found for this target.</p>
      )}
      <h3>What to improve</h3>
      {missing.length ? (
        <>
          <div className="tags">
            {missing.map((r) => (
              <span className="amber" key={r.skill}>
                <MinusCircle size={15} />
                {r.skill}
              </span>
            ))}
          </div>
          <p>
            Only add a missing skill if you can back it up. Describe a project,
            your specific contribution and how you checked the result.
          </p>
        </>
      ) : (
        <p>
          All listed terms matched. Check that each skill is backed by a
          specific example.
        </p>
      )}
      <details className="tool-details">
        <summary>Review extracted profile</summary>
        <p>
          Enter one item per line. Changes are self-reported. Editing the skills
          list recalculates coverage.
        </p>
        <form onSubmit={correct}>
          <div className="tool-fields">
            {["skills", "education", "projects", "experience"].map((k) => (
              <label key={k}>
                {k[0].toUpperCase() + k.slice(1)}
                <textarea
                  name={k}
                  defaultValue={(report.profile?.[k] || []).join("\n")}
                />
              </label>
            ))}
          </div>
          <Alert message={error} />
          <button className="button-primary" disabled={busy}>
            {busy ? "Saving…" : "Save corrections"}
          </button>
        </form>
      </details>
    </section>
  );
}
export default function ResumeAnalyzer() {
  const history = useLoad("/resume-reports"),
    catalog = useLoad("/roles");
  const [report, setReport] = useState(),
    [mode, setMode] = useState("Target role"),
    [role, setRole] = useState("Frontend developer"),
    [description, setDescription] = useState(""),
    [file, setFile] = useState(),
    [drag, setDrag] = useState(false);
  const input = useRef(null),
    { busy, error, run, setError } = useAction();
  const choose = (f) => {
    setDrag(false);
    setError("");
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) || f.size > 4194304 || !f.size) {
      setFile(null);
      setError("Choose a non-empty PDF up to 4 MB.");
      return;
    }
    setFile(f);
  };
  function show(value) {
    setReport(value);
    focusResult();
  }
  function save(value) {
    show(value);
    history.reload();
  }
  function analyze(e) {
    e.preventDefault();
    if (!file) {
      setError("Choose a PDF resume first.");
      return;
    }
    const data = new FormData();
    data.append("file", file);
    data.append("consent", String(e.currentTarget.elements.consent.checked));
    if (mode === "Target role") data.append("role", role);
    else data.append("description", description.trim());
    run(async () => {
      save(await post("/resumes/analyze", data));
      setFile(null);
      setDescription("");
    });
  }
  return (
    <>
      <Heading title="Resume analyzer">
        Compare your resume with a role or job description and see which skills
        have evidence.
      </Heading>
      <div className="tool-layout">
        {report ? (
          <Report
            key={report.id}
            report={report}
            save={save}
            back={() => show(null)}
          />
        ) : (
          <form
            className="panel tool-panel"
            onSubmit={analyze}
            id="tool-result"
            tabIndex="-1"
          >
            <Title icon={FileText}>Your resume</Title>
            <div
              className={"drop-area " + (drag ? "drag" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                choose(e.dataTransfer.files[0]);
              }}
            >
              <input
                type="file"
                hidden
                ref={input}
                accept=".pdf,application/pdf"
                aria-label="PDF resume"
                onChange={(e) => {
                  choose(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              {file ? (
                <>
                  <CheckCircle2 size={28} />
                  <b>{file.name}</b>
                  <span>{Math.ceil(file.size / 1024)} KB</span>
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => setFile(null)}
                  >
                    <X size={16} />
                    Remove file
                  </button>
                </>
              ) : (
                <>
                  <FileUp size={30} />
                  <b>
                    Drop your PDF here or{" "}
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => input.current.click()}
                    >
                      choose a file
                    </button>
                  </b>
                  <span>Up to 4 MB · 30 pages · Selectable text</span>
                </>
              )}
            </div>
            <h3>Compare against</h3>
            <Segments
              options={["Target role", "Job description"]}
              value={mode}
              onChange={setMode}
              label="Compare against"
            />
            {mode === "Target role" ? (
              <>
                <Alert message={catalog.error} retry={catalog.reload} />
                <label>
                  Target role
                  <select
                    required
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {Object.keys(catalog.data?.roles || {}).map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <label>
                Job description
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={10000}
                  required
                  placeholder="Paste the skills and responsibilities from a job listing"
                />
              </label>
            )}
            <label className="consent">
              <input type="checkbox" name="consent" required />
              <span>
                I agree to process my PDF and save the extracted report. The PDF
                is discarded after analysis.
              </span>
            </label>
            <Alert message={error} />
            <button
              className="button-primary"
              disabled={busy || (mode === "Target role" && !catalog.data)}
            >
              {busy ? "Reading PDF…" : "Analyze resume"}
              <ArrowRight size={17} />
            </button>
          </form>
        )}
        <aside className="tool-stack">
          <section className="panel tool-panel">
            <Title icon={Target}>
              {report
                ? "Report privacy"
                : mode === "Target role"
                  ? "Skills to match"
                  : "How matching works"}
            </Title>
            {report ? (
              <p>
                <ShieldCheck size={16} /> Only your account can open this saved
                report. Your corrections are labeled separately.
              </p>
            ) : (
              <>
                {mode === "Target role" && (
                  <div className="tags">
                    {catalog.data?.roles[role]?.map((s) => (
                      <span key={s}>{s}</span>
                    ))}
                  </div>
                )}
                <p>
                  Common names count once per skill. HTML5 counts as HTML,
                  CSS3 as CSS, and sklearn as Scikit-learn. You can review
                  the matching text and correct missed skills.
                </p>
              </>
            )}
          </section>
          <HistoryPanel
            load={history}
            rows={history.data?.reports}
            title="Past reports"
            describe={(r) => (
              <b>
                {r.role || "Job description"} · {r.match_percent}%
              </b>
            )}
            open={show}
            empty="Your reports will appear here after your first analysis."
          />
        </aside>
      </div>
    </>
  );
}
