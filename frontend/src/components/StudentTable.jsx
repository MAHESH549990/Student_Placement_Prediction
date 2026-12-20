import React from "react";
import { asPercent } from "./StudentMeters";
import { isSynthetic } from "./PredictionNotice";
export default function StudentTable({ rows }) {
  if (!rows.length)
    return <div className="empty">No placement checks saved yet.</div>;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>STUDENT</th>
            <th>CGPA</th>
            <th>SKILL</th>
            <th>RESULT</th>
            <th>PLACEMENT LIKELIHOOD</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td data-label="Student">
                <b>{r.name}</b>
                <small>{r.degree || r.email || "Student"}</small>
              </td>
              <td data-label="CGPA">
                {r.cgpa ?? (r.sgpa != null ? "SGPA " + r.sgpa : "—")}
              </td>
              <td data-label="Skill">{r.technical_skills || "—"}</td>
              <td data-label="Estimate">
                <span
                  className={`pill ${r.prediction === "Placed" ? "placed" : r.prediction === "Not Placed" ? "not-placed" : "unknown"}`}
                >
                  {r.prediction}
                </span>
                <small>
                  {isSynthetic(r)
                    ? "Synthetic demo"
                    : r.data_source || "Source unknown"}
                  {" · Real-world accuracy unverified"}
                </small>
              </td>
              <td data-label="Likelihood">
                <div className="score">
                  <span>
                    <i
                      style={{
                        width: `${asPercent(r.probability) ?? 0}%`,
                      }}
                    />
                  </span>
                  <b>{asPercent(r.probability) == null ? "—" : `${asPercent(r.probability)}%`}</b>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
