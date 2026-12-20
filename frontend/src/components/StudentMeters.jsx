import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
} from "lucide-react";
import { when } from "./WorkspaceTools";
import PredictionNotice, { isSynthetic } from "./PredictionNotice";

export function asPercent(probability) {
  return Number.isFinite(probability) && probability >= 0 && probability <= 1
    ? Number((probability * 100).toFixed(1))
    : null;
}

export function ProgressBar({ value, label, tone = "green", marker }) {
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return (
    <span
      className={"student-meter meter-" + tone}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={value + "%"}
    >
      <span className="meter-fill" style={{ width: value + "%" }} />
      {Number.isFinite(marker) && marker >= 0 && marker <= 100 && (
        <span className="meter-marker" style={{ left: marker + "%" }} />
      )}
    </span>
  );
}

export function completion(tasks) {
  const done = tasks.filter((task) => task.status === "complete").length;
  return {
    done,
    total: tasks.length,
    percent: tasks.length ? Math.round((done * 100) / tasks.length) : null,
  };
}

export function RoadmapBar({ plan, jumpToTask = false, onUpdate, busy }) {
  const tasks = plan.tasks || [];
  const [choice, setChoice] = useState(null);
  const { done, total, percent } = completion(tasks);
  if (!total) return <p>No tasks in this roadmap.</p>;
  const next = tasks.find((t) => t.status !== "complete");
  const task = tasks.find((t) => t.id === choice) || next || tasks[total - 1];
  const complete = task.status === "complete";
  function select(t) {
    setChoice(t.id);
    if (jumpToTask) {
      const target = document.getElementById(`task-${plan.id}-${t.id}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    }
  }
  return (
    <div className="roadmap-bar">
      <div className="roadmap-count">
        <div aria-live="polite">
          <strong>{percent}%</strong>
          <span>
            {done}/{total} tasks complete · self-reported
          </span>
        </div>
        {!next ? (
          <b>
            <CheckCircle2 size={17} /> Roadmap complete
          </b>
        ) : (
          !jumpToTask &&
          task.id !== next.id && (
            <ProgressLink onClick={() => select(next)}>
              Next task · Week {next.week}
            </ProgressLink>
          )
        )}
      </div>
      <ProgressBar value={percent} label="Roadmap completion" />
      <div
        className="roadmap-weeks"
        role="group"
        aria-label={jumpToTask ? "Jump to a task" : "Choose a week"}
      >
        {tasks.map((t) => {
          const finished = t.status === "complete";
          const name =
            "Week " +
            t.week +
            " · " +
            t.title +
            (finished ? " · Complete" : " · Pending");
          return (
            <button
              key={t.id}
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={task.id === t.id}
              data-done={finished}
              disabled={busy}
              onClick={() => select(t)}
            >
              {finished && <Check size={15} strokeWidth={3} />}
              {t.week}
            </button>
          );
        })}
      </div>
      {jumpToTask ? (
        <small>Select a week to jump to its task.</small>
      ) : (
        <div className="week-preview">
          <div aria-live="polite">
            <b>
              Week {task.week} · {task.title}
            </b>
            <span>
              <Clock3 size={15} /> {task.hours}{" "}
              {task.hours === 1 ? "hour" : "hours"} ·{" "}
              {complete ? "Completed" : "Pending"}
            </span>
            <p>
              {task.exercise} {task.criterion}
            </p>
          </div>
          <button
            className={complete ? "button-secondary" : "button-primary"}
            disabled={busy}
            onClick={() => onUpdate(task)}
          >
            {busy ? (
              "Saving…"
            ) : complete ? (
              "Reopen task"
            ) : (
              <>
                <CheckCircle2 size={17} /> Mark complete
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export function ScoreRow({ title, subtitle, label, value, tone, children }) {
  const available = Number.isFinite(value) && value >= 0 && value <= 100;
  return (
    <details className="score-row">
      <summary>
        <span className="score-copy">
          <b>{title}</b>
          <small>{subtitle}</small>
        </span>
        {available ? (
          <ProgressBar label={label} value={value} tone={tone} />
        ) : (
          <span />
        )}
        <strong>{available ? value + "%" : "—"}</strong>
        <ChevronDown className="score-chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="score-details">{children}</div>
    </details>
  );
}

export function PlacementRow({ record, previous }) {
  const value = asPercent(record.probability);
  const prior = asPercent(previous?.probability);
  const version = record.model_version;
  const comparable =
    version && version !== "legacy" && version === previous?.model_version;
  const difference =
    value != null && prior != null && comparable
      ? Number((value - prior).toFixed(1))
      : null;
  const synthetic = isSynthetic(record);
  const date = when(record.created_at) || "Undated check";
  return (
    <ScoreRow
      title={date + " · " + (record.prediction || "Saved check")}
      subtitle={`${synthetic ? "Synthetic demo" : record.data_source || "Source unknown"} · Real-world accuracy unverified · ${version ? "Model " + version.slice(0, 8) : "Legacy model"}`}
      label={"Placement estimate on " + date}
      value={value}
    >
      <PredictionNotice record={record} compact />
      <div className="score-facts">
        <span>
          {record.cgpa != null
            ? "CGPA " + record.cgpa
            : record.sgpa != null
              ? "SGPA " + record.sgpa
              : "CGPA unavailable"}
        </span>
        <span>{record.technical_skills || "Skill unavailable"}</span>
        <span>
          {record.projects ?? "—"}{" "}
          {record.projects === 1 ? "project" : "projects"}
        </span>
        <span>
          {record.internships ?? "—"}{" "}
          {record.internships === 1 ? "internship" : "internships"}
        </span>
        <span>
          {record.backlogs ?? "—"}{" "}
          {record.backlogs === 1 ? "backlog" : "backlogs"}
        </span>
      </div>
      <p>
        {[record.degree, record.model, record.data_source]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {difference != null ? (
        <p>
          {difference > 0 ? "+" : ""}
          {difference} percentage points since the previous check with this
          model.
        </p>
      ) : previous && !comparable ? (
        <p>
          These checks do not share a verified model version, so the change is
          hidden.
        </p>
      ) : null}
      {record.recommendations?.[0]?.title && (
        <p>
          <b>Next step</b> · {record.recommendations[0].title}
        </p>
      )}
    </ScoreRow>
  );
}

export function ProgressLink({ onClick, children }) {
  return (
    <button type="button" className="progress-link" onClick={onClick}>
      {children} <ArrowRight size={16} />
    </button>
  );
}
