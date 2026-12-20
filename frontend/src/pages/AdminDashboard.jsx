import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  CloudUpload,
  Download,
  FileSpreadsheet,
  GraduationCap,
  RefreshCw,
  Sparkles,
  Users,
  BookOpen,
  ClipboardList,
  BriefcaseBusiness as DriveIcon,
  ChartNoAxesColumn,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, download } from "../api";
import StatCard from "../components/StatCard";
import StudentTable from "../components/StudentTable";
import WorkspaceShortcuts from "../components/WorkspaceShortcuts";

function percent(value) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "—";
}

export default function AdminDashboard({ page, setPage }) {
  const [data, setData] = useState(null),
    [metrics, setMetrics] = useState(null),
    [rows, setRows] = useState([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const file = useRef();
  const modelRequest = useRef(0);
  const recordsRequest = useRef(0);
  const [success, setSuccess] = useState("");

  async function loadModel() {
    const id = ++modelRequest.current;
    try {
      const model = await api("/model/metrics");
      if (id === modelRequest.current) setMetrics(model);
    } catch (e) {
      if (id !== modelRequest.current) return;
      setMetrics(null);
      setError(e.message);
    }
  }
  async function refresh() {
    setError("");
    loadModel();
    if (page === "Data & models") return;
    const id = ++recordsRequest.current;
    try {
      const [overview, records] = await Promise.all([
        api("/overview"),
        api("/students"),
      ]);
      if (id !== recordsRequest.current) return;
      setData(overview);
      setRows(records.students);
    } catch (e) {
      if (id === recordsRequest.current) setError(e.message);
    }
  }
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      ++modelRequest.current;
      ++recordsRequest.current;
      window.removeEventListener("focus", refresh);
    };
  }, [page]);
  async function upload(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("source_type", document.getElementById("dataset-source").value);
      const trained = await api("/data/upload", { method: "POST", body: fd });
      // Ignore any older metrics response still in flight when training finishes.
      ++modelRequest.current;
      setMetrics(trained);
      setSuccess("Model trained and activated.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }
  function exportCsv() {
    download("/admin/reports/assessments.csv", "placement-records.csv").catch(
      (e) => setError(e.message),
    );
  }
  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">PLACEMENT INTELLIGENCE / ADMIN</span>
          <h1>
            {page === "Students"
              ? "Student records"
              : page === "Data & models"
                ? "Data & models"
                : "Placement overview"}{" "}
            <span>✳</span>
          </h1>
          <p>
            {page === "Students"
              ? "Review predictions submitted by students."
              : "Review student assessments and model performance."}
          </p>
        </div>
        <div className="admin-actions">
          <button className="button-secondary" onClick={refresh}>
            <RefreshCw size={16} /> Refresh
          </button>
          {page !== "Data & models" && (
            <button
              className="button-primary"
              onClick={() => setPage("Data & models")}
            >
              <CloudUpload size={16} /> Train model
            </button>
          )}
        </div>
      </div>
      {error && <div className="inline-error">{error}</div>}
      {/synthetic/i.test(metrics?.source ?? data?.source ?? "") && (
        <div className="notice">
          <Sparkles size={16} />
          <span>
            <b>Demo model active.</b> Evaluation metrics are based on synthetic
            data and have no verified real-world predictive accuracy. Student
            counts below come only from actual saved predictions.
          </span>
          {page !== "Data & models" && (
            <button onClick={() => setPage("Data & models")}>
              Upload dataset <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
      {page === "Overview" && (
        <>
          <div className="stats-grid">
            <StatCard
              label="Student predictions"
              value={data?.total_students ?? "—"}
              detail={(data?.inconclusive_count || 0) + " inconclusive"}
              icon={Users}
              tone="blue"
            />
            <StatCard
              label="Placed estimates"
              value={data?.placed_count ?? "—"}
              detail={
                data?.total_students
                  ? `${Math.round((data.placed_count / data.total_students) * 100)}% of saved predictions`
                  : "No predictions yet"
              }
              icon={BriefcaseBusiness}
              tone="green"
            />
            <StatCard
              label="Not placed estimates"
              value={data?.not_placed_count ?? "—"}
              detail="Actual saved predictions"
              icon={GraduationCap}
              tone="gold"
            />
            <StatCard
              label="Model accuracy"
              value={percent(metrics?.metrics.accuracy)}
              detail={`Baseline · ${percent(metrics?.metrics.baseline_accuracy)}`}
              icon={Activity}
              tone="purple"
            />
          </div>
          <WorkspaceShortcuts
            title="Manage your workspace"
            onNavigate={setPage}
            items={[
              {
                page: "Learning resources",
                title: "Learning resources",
                detail: "Publish PDFs and links",
                icon: BookOpen,
              },
              {
                page: "Question bank",
                title: "Question bank",
                detail: "Create practice questions",
                icon: ClipboardList,
                tone: "blue",
              },
              {
                page: "Companies & drives",
                title: "Placement drives",
                detail: "Manage opportunities",
                icon: DriveIcon,
                tone: "gold",
              },
              {
                page: "Training & skill gaps",
                title: "Training & skill gaps",
                detail: "Review and assign training",
                icon: ChartNoAxesColumn,
              },
            ]}
          />
          <div className="admin-grid">
            <section className="panel admin-chart">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">REAL SAVED PREDICTIONS</span>
                  <h2>Monthly assessment counts</h2>
                </div>
                <span className="live-tag">
                  <i /> LIVE DATA
                </span>
              </div>
              {data?.monthly?.length ? (
                <ResponsiveContainer width="100%" height={235}>
                  <AreaChart data={data.monthly}>
                    <defs>
                      <linearGradient
                        id="liveGreen"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#248761"
                          stopOpacity={0.2}
                        />
                        <stop
                          offset="100%"
                          stopColor="#248761"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      stroke="#edf0ef"
                      strokeDasharray="3 5"
                    />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Area
                      dataKey="total"
                      type="monotone"
                      stroke="#218361"
                      fill="url(#liveGreen)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="chart-empty">
                  <Activity size={24} />
                  <b>Waiting for student predictions</b>
                  <span>
                    Monthly results appear here as students submit placement
                    checks.
                  </span>
                </div>
              )}
            </section>
            <section className="panel model-card">
              <span className="eyebrow">ACTIVE PREDICTION MODEL</span>
              <div className="model-avatar">
                <Activity size={23} />
              </div>
              <h2>
                {metrics?.name ||
                  (error ? "Model unavailable" : "Loading model…")}
              </h2>
              <p>
                {metrics?.metrics?.cv_brier
                  ? "Selected by cross-validated probability error (Brier score)."
                  : "Earlier model version. Review its evaluation before use."}
              </p>
              <div className="metric-pair">
                <span>
                  F1 score
                  <b>{percent(metrics?.metrics.f1)}</b>
                </span>
                <span>
                  Dataset rows<b>{metrics?.rows ?? "—"}</b>
                </span>
              </div>
              <div className="model-source">
                <span>Training data</span>
                <b>{metrics?.source || "—"}</b>
              </div>
              <button
                className="link-button"
                onClick={() => setPage("Data & models")}
              >
                Manage training data <ArrowRight size={15} />
              </button>
            </section>
          </div>
          <section className="panel admin-records">
            <div className="panel-head">
              <div>
                <span className="eyebrow">STUDENT PIPELINE</span>
                <h2>Latest student predictions</h2>
              </div>
              <div className="record-actions">
                <button className="button-secondary" onClick={exportCsv}>
                  <Download size={15} /> Export CSV
                </button>
                <button
                  className="link-button"
                  onClick={() => setPage("Students")}
                >
                  All students <ArrowRight size={15} />
                </button>
              </div>
            </div>
            <StudentTable rows={rows.slice(0, 6)} />
          </section>
        </>
      )}
      {page === "Students" && (
        <section className="panel admin-records">
          <div className="panel-head">
            <div>
              <span className="eyebrow">DIRECTORY</span>
              <h2>Saved student predictions · {rows.length}</h2>
            </div>
            <button className="button-secondary" onClick={exportCsv}>
              <Download size={15} /> Export CSV
            </button>
          </div>
          <StudentTable rows={rows} />
        </section>
      )}
      {page === "Data & models" && (
        <section className="panel upload-card">
          <div className="upload-icon">
            <FileSpreadsheet size={22} />
          </div>
          <span className="eyebrow">MODEL TRAINING</span>
          <h2>Train on your placement data</h2>
          <p>
            Upload a CSV with a <code>placed</code> target column. Use at least
            20 rows, one per student, with at least three examples of each
            outcome and all eight profile columns. Missing individual values are
            imputed.
          </p>
          <label>
            Dataset source{" "}
            <select id="dataset-source" defaultValue="unverified">
              <option value="unverified">Unverified</option>
              <option value="synthetic">Synthetic demo</option>
              <option value="verified historical">Verified historical</option>
            </select>
          </label>
          <button
            className="upload-target"
            onClick={() => file.current?.click()}
            disabled={busy}
          >
            <CloudUpload size={25} />
            <b>{busy ? "Training models…" : "Choose a CSV file"}</b>
            <span>CSV format · Up to 10,000 rows</span>
          </button>
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={upload}
          />
          {success && (
            <p role="status" className="success">
              {success}
            </p>
          )}
          <div className="model-source">
            <span>Current model</span>
            <b>{metrics?.name || "—"}</b>
          </div>
          <div className="model-source">
            <span>Training source</span>
            <b>{metrics?.source || "—"}</b>
          </div>
          <div className="model-source">
            <span>Dataset rows</span>
            <b>{metrics?.rows ?? "—"}</b>
          </div>
          <Evaluation data={metrics?.metrics} />
        </section>
      )}
    </>
  );
}

function Evaluation({ data: m }) {
  if (!m) return null;
  return (
    <div className="evaluation">
      <h3>
        Evaluation {m.test_rows ? "· " + m.test_rows + " held-out records" : ""}
      </h3>
      {m.confusion_matrix?.length === 2 &&
        [0, 1].some(
          (i) => m.confusion_matrix[0][i] + m.confusion_matrix[1][i] === 0,
        ) && (
          <p className="model-warning">
            Only one outcome was predicted across the evaluation set. Student
            results are marked inconclusive.
          </p>
        )}
      <div className="tags">
        {["accuracy", "precision", "recall", "f1", "roc_auc", "brier"].map(
          (k) =>
            m[k] != null && (
              <span key={k}>
                {k.replace("_", " ").toUpperCase()} ·{" "}
                {k === "roc_auc" || k === "brier" ? m[k] : percent(m[k])}
              </span>
            ),
        )}
      </div>
      {m.cv_brier && (
        <>
          <p>
            Lower Brier scores mean smaller probability errors. The constant
            training-rate baseline scored {m.baseline_brier} on the evaluation
            set.
          </p>
          <h3>Cross-validation on training rows</h3>
          {Object.entries(m.cv_brier).map(([k, v]) => (
            <p key={k}>
              {k} · {v}
            </p>
          ))}
        </>
      )}
      {m.calibration?.length > 0 && (
        <>
          <h3>Calibration</h3>
          {m.calibration.map((c, i) => (
            <p key={i}>
              {c.count} records · {(c.mean_probability * 100).toFixed(1)}%
              predicted · {(c.observed_rate * 100).toFixed(1)}% observed
            </p>
          ))}
        </>
      )}
    </div>
  );
}
