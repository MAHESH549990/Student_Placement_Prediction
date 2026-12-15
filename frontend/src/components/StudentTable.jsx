import React from "react";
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
              <td>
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
                  {r.demo_model || /synthetic/i.test(r.data_source)
                    ? "Synthetic demo"
                    : r.data_source || "Source unknown"}
                </small>
              </td>
              <td data-label="Likelihood">
                <div className="score">
                  <span>
                    <i
                      style={{
                        width: `${Math.round((r.probability || 0) * 100)}%`,
                      }}
                    />
                  </span>
                  <b>{Math.round((r.probability || 0) * 100)}%</b>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
