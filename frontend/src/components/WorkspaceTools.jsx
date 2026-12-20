import React, { useState, useEffect } from "react";
import { AlertCircle, ChevronRight, History } from "lucide-react";
import { api } from "../api";

export const when = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
export function useLoad(path) {
  const [state, set] = useState({ pending: true });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!path) {
      set({ data: null, path });
      return;
    }
    let current = true;
    set((previous) =>
      previous.path === path
        ? { ...previous, pending: true }
        : { path, pending: true },
    );
    api(path)
      .then((data) => current && set({ data, path }))
      .catch((e) => current && set({ error: e.message, path }));
    return () => {
      current = false;
    };
  }, [path, attempt]);
  const reload = React.useCallback(() => retry((n) => n + 1), []);
  return { ...(state.path === path ? state : { pending: true }), reload };
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      return await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, setError };
}
export const post = (path, body = {}, method = "POST") =>
  api(path, {
    method,
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
export function Heading({ title, children, section = "Career preparation" }) {
  return (
    <div className="welcome-row">
      <div>
        <span className="eyebrow">{section.toUpperCase()}</span>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </div>
  );
}
export function Title({ icon: Icon, children }) {
  return (
    <h2 className="tool-title">
      <span>
        <Icon size={21} />
      </span>
      {children}
    </h2>
  );
}
export function Alert({ message, retry }) {
  return message ? (
    <div className="feedback-error" role="alert">
      <AlertCircle size={19} />
      <span>{message}</span>
      {retry && (
        <button className="button-secondary" onClick={retry} type="button">
          Retry
        </button>
      )}
    </div>
  ) : null;
}
export function HistoryPanel({
  load,
  title,
  rows = [],
  describe,
  open,
  empty,
}) {
  return (
    <section className="panel tool-panel">
      <Title icon={History}>{title}</Title>
      {load.pending ? (
        <p role="status">Loading history…</p>
      ) : load.error ? (
        <Alert message={load.error} retry={load.reload} />
      ) : rows.length ? (
        rows.map((r) => (
          <button className="history-item" key={r.id} onClick={() => open(r)}>
            <span>
              {describe(r)}
              <small>{when(r.completed_at || r.created_at)}</small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))
      ) : (
        <p>{empty}</p>
      )}
    </section>
  );
}
export function Meter({ value }) {
  return (
    <div className="history-bar">
      <i style={{ width: value + "%" }} />
    </div>
  );
}
export function Segments({ options, value, onChange, label }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
export function focusResult() {
  requestAnimationFrame(() => document.getElementById("tool-result")?.focus());
}
