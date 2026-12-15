import React, { useState } from "react";
import {
  Github,
  ExternalLink,
  FileSearch,
  ArrowRight,
  GitBranch,
} from "lucide-react";
import {
  Alert,
  Heading,
  HistoryPanel,
  post,
  Title,
  useAction,
  useLoad,
  focusResult,
  when,
} from "../components/WorkspaceTools";

export default function PortfolioAnalyzer() {
  const history = useLoad("/portfolio-reports"),
    { run, error, busy, setError } = useAction();
  const [url, setUrl] = useState(""),
    [contribution, note] = useState(""),
    [repos, setRepos] = useState([]),
    [report, setReport] = useState();
  function open(r) {
    setReport(r);
    setError("");
    focusResult();
  }
  function analyze(e) {
    e.preventDefault();
    run(async () => {
      const result = await post("/portfolio/analyze", { url, contribution });
      if (result.repositories) {
        setRepos(result.repositories);
        setUrl(result.repositories[0]);
        return;
      }
      history.reload();
      open(result);
      setRepos([]);
      setUrl("");
      note("");
    });
  }
  return (
    <>
      <Heading title="Portfolio analyzer">
        Review documentation, project setup and test evidence in a public GitHub
        repository.
      </Heading>
      <div className="tool-layout">
        {report ? (
          <section className="panel tool-panel" id="tool-result" tabIndex="-1">
            <div className="tool-row">
              <Title icon={GitBranch}>Project review</Title>
              <button className="button-secondary" onClick={() => open(null)}>
                New review
              </button>
            </div>
            <a href={report.url} target="_blank" rel="noreferrer">
              {report.url.slice(19)} <ExternalLink size={16} />
            </a>
            <p>
              {report.language || "Primary language unavailable"} ·{" "}
              {when(report.created_at)}{" "}
              {report.files_reviewed != null &&
                " · " + report.files_reviewed + " file paths reviewed"}
            </p>
            {report.partial && (
              <p>GitHub returned a partial tree. Other files may exist.</p>
            )}
            {report.checks?.map((c) => (
              <div className="evidence" key={c.title}>
                <FileSearch size={19} />
                <div>
                  <b>{c.title}</b>
                  <p>{c.tip}</p>
                  {c.paths.map((p) => (
                    <a
                      className="path-link"
                      key={p.name}
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {p.name} <ExternalLink size={14} />
                    </a>
                  ))}
                </div>
              </div>
            ))}
            {report.feedback?.map((f) => (
              <p key={f}>{f}</p>
            ))}
            {report.contribution && (
              <>
                <h3>Your contribution · self-reported</h3>
                <p>{report.contribution}</p>
              </>
            )}
          </section>
        ) : (
          <form
            className="panel tool-panel"
            id="tool-result"
            tabIndex="-1"
            onSubmit={analyze}
          >
            <Title icon={Github}>Connect a public project</Title>
            {repos.length ? (
              <>
                <label>
                  Choose a repository
                  <select value={url} onChange={(e) => setUrl(e.target.value)}>
                    {repos.map((r) => (
                      <option value={r} key={r}>
                        {r.slice(19)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    setRepos([]);
                    setUrl("");
                  }}
                >
                  Use another URL
                </button>
              </>
            ) : (
              <label>
                GitHub profile or repository URL
                <input
                  type="url"
                  required
                  maxLength={300}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com/owner/project"
                />
              </label>
            )}
            <label>
              Your contribution (optional)
              <textarea
                maxLength={1000}
                value={contribution}
                onChange={(e) => note(e.target.value)}
                placeholder="Which parts did you design, build or test?"
              />
            </label>
            <Alert message={error} />
            <button className="button-primary" disabled={busy}>
              {busy ? "Checking GitHub…" : "Review portfolio"}
              <ArrowRight size={17} />
            </button>
          </form>
        )}
        <aside className="tool-stack">
          <section className="panel tool-panel">
            <Title icon={FileSearch}>What we check</Title>
            <p>
              Choose from up to 30 recently updated public repositories or paste
              a project link.
            </p>
            <p>
              We inspect visible filenames and README keywords. Code is never
              run. Your notes stay in GradPath.
            </p>
          </section>
          <HistoryPanel
            title="Past reviews"
            load={history}
            rows={history.data?.reports}
            open={open}
            describe={(r) => <b>{r.url.slice(19)}</b>}
            empty="Your first review will appear here."
          />
        </aside>
      </div>
    </>
  );
}
