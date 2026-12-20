import React, { useState } from "react";
import { FolderCheck, ShieldCheck } from "lucide-react";
import {
  Alert,
  Heading,
  post,
  useAction,
  useLoad,
} from "../../components/WorkspaceTools";
import { Select, Load, Panel, notice } from "./ReadinessTools";

export function StaffAccess() {
  const load = useLoad("/admin/staff-grants"),
    action = useAction();
  const [id, setId] = useState(""),
    [cohort, setCohort] = useState(""),
    [role, setRole] = useState("member");
  function save(data) {
    action.run(async () => {
      await post("/admin/staff-grants", data);
      load.reload();
    });
  }
  return (
    <>
      <Heading title="Staff access">
        Grant or revoke cohort-scoped access using an existing account ID.
      </Heading>
      <Panel title="Cohort permissions" icon={ShieldCheck}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({
              user_id: id.trim(),
              cohort: cohort.trim(),
              role,
              active: true,
            });
          }}
        >
          <label>
            Account ID
            <input
              required
              maxLength={100}
              value={id}
              onChange={(e) => setId(e.target.value)}
            />
          </label>
          <label>
            Cohort
            <input
              required
              maxLength={50}
              value={cohort}
              onChange={(e) => setCohort(e.target.value)}
            />
          </label>
          <Select
            label="Access type"
            value={role}
            values={["member", "recruiter", "faculty"]}
            onChange={setRole}
          />
          <button className="button-primary" disabled={action.busy}>
            Grant access
          </button>
        </form>
        <Alert message={action.error} />
        <Load load={load}>
          {[
            ...(load.data?.grants || []),
            ...(load.data?.memberships || []),
          ].map((r) => (
            <article className="workspace-record" key={r.id}>
              <b>
                {r.role} · {r.cohort}
              </b>
              <p>
                {r.user_id} · {r.active ? "Active" : "Revoked"}
              </p>
              <button
                className="button-secondary"
                disabled={action.busy}
                onClick={() =>
                  save({
                    user_id: r.user_id,
                    role: r.role,
                    cohort: r.cohort,
                    active: !r.active,
                  })
                }
              >
                {r.active ? "Revoke" : "Restore"} access
              </button>
            </article>
          ))}
        </Load>
      </Panel>
    </>
  );
}
export function StaffDashboard({ page }) {
  const load = useLoad("/staff/dashboard");
  const role =
    page === "Recruiter dashboard"
      ? "recruiter"
      : page === "Faculty dashboard"
        ? "faculty"
        : null;
  return (
    <>
      <Heading title={page}>
        Access is limited to assigned cohorts and shared portfolios.
      </Heading>
      <Panel title="Assigned cohorts" icon={ShieldCheck}>
        <Load load={load}>
          {load.data?.views
            ?.filter((v) => !role || v.role === role)
            .map((v) => (
              <article className="workspace-record" key={v.role + v.cohort}>
                <h3>
                  {v.role} · {v.cohort}
                </h3>
                {v.role === "faculty" ? (
                  <>
                    <p>
                      {v.students} members · {v.assessment_records} assessment
                      records
                    </p>
                    <h4>Practice topics to review</h4>
                    <p>{v.gap_note}</p>
                    {v.practice_gaps?.length ? (
                      v.practice_gaps.map((gap) => (
                        <p key={gap.topic}>
                          {gap.topic} · {gap.below_threshold} of {gap.assessed}{" "}
                          below 70%
                        </p>
                      ))
                    ) : (
                      <p>No topic aggregates available.</p>
                    )}
                  </>
                ) : v.shared_portfolios.length ? (
                  v.shared_portfolios.map((p, i) => (
                    <div key={i}>
                      <b>{p.name}</b>
                      {p.certificates.map((c) => (
                        <p key={c.topic}>
                          {c.topic} ·{" "}
                          {new Date(c.issued_at).toLocaleDateString()}
                        </p>
                      ))}
                    </div>
                  ))
                ) : (
                  <p>No shared portfolios in this cohort.</p>
                )}
              </article>
            ))}
        </Load>
      </Panel>
    </>
  );
}
export function Reports() {
  const [page, setPage] = useState(1),
    [kind, setKind] = useState("Certificates");
  const load = useLoad(
    (kind === "Certificates"
      ? "/admin/readiness-report"
      : "/admin/prediction-report") +
      "?page=" +
      page +
      "&size=10",
  );
  return (
    <>
      <Heading title="Readiness reports">
        Page through assessment records without exposing student identities.
      </Heading>
      <Panel title="Administrative reporting" icon={FolderCheck}>
        <label>
          Report type
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
            }}
          >
            <option>Certificates</option>
            <option>Placement checks</option>
          </select>
        </label>
        <Load load={load}>
          <p>
            {kind === "Certificates"
              ? "Unproctored assessment records. These do not establish identity."
              : load.data?.notice}
          </p>
          <p>
            {load.data?.total || 0} records · Page {page}
          </p>
          {load.data?.records?.length ? (
            load.data.records.map((r, i) => (
              <article className="workspace-record" key={i}>
                {kind === "Certificates" ? (
                  <p>
                    {r.topic} · {r.score}/10 ·{" "}
                    {new Date(r.issued_at).toLocaleDateString()}
                  </p>
                ) : (
                  <>
                    <p>
                      {r.prediction || "Unknown label"} ·{" "}
                      {typeof r.probability === "number"
                        ? Math.round(r.probability * 100) + "%"
                        : "No estimate"}
                    </p>
                    <p>
                      {r.created_at
                        ? new Date(r.created_at).toLocaleDateString()
                        : "Unknown date"}{" "}
                      · {r.model_version || "Legacy model"}
                    </p>
                    <p>
                      {r.demo_model === false
                        ? "Source validity requires independent review."
                        : "Synthetic or unverified model source."}
                    </p>
                  </>
                )}
              </article>
            ))
          ) : (
            <p>No records on this page.</p>
          )}
          <div className="workspace-actions">
            <button
              className="button-secondary"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              className="button-secondary"
              disabled={page * 10 >= (load.data?.total || 0)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </Load>
      </Panel>
    </>
  );
}
