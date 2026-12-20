import React from "react";
import { Alert, Title } from "../../components/WorkspaceTools";

export const notice =
  "Unproctored GradPath assessment record. This is not external accreditation or proof of identity.";
export const roles = [
  "Frontend developer",
  "Backend developer",
  "Data analyst",
  "ML engineer",
  "Full stack developer",
];

export function Result({ children }) {
  return children ? (
    <div className="workspace-result" role="status">
      {children}
    </div>
  ) : null;
}
export function Select({ label, value, values, onChange }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function Load({ load, children }) {
  if (load.pending && !load.data) return <p role="status">Loading…</p>;
  if (load.error) return <Alert message={load.error} retry={load.reload} />;
  return children;
}
export function Panel({ title, icon, children }) {
  return (
    <section className="panel tool-panel">
      <Title icon={icon}>{title}</Title>
      {children}
    </section>
  );
}
