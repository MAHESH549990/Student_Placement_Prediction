import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  CircleMinus,
} from "lucide-react";
import { api } from "../api";
import { Alert, post, useAction, when } from "./WorkspaceTools";
import "./DriveEligibility.css";

const academic = { cgpa: "CGPA", backlogs: "Active backlogs" };

function EligibilityDetails({ result, onPlacementCheck }) {
  const criteria = result.checks.filter((c) => c.criterion in academic);
  const skills = result.checks.filter((c) => !(c.criterion in academic));
  const incomplete = criteria.some((c) => c.met == null);
  const matches = skills.filter((c) => c.met);
  const unlisted = skills.filter((c) => !c.met).map((c) => c.criterion);
  const noProfile = criteria.every((c) => c.actual == null);
  return (
    <div className="drive-result">
      <div className="drive-heading">
        <h4>{result.status}</h4>
        {result.assessment_date && (
          <span>Placement check · {when(result.assessment_date)}</span>
        )}
      </div>
      <p>
        {incomplete && !result.missing_fields
          ? "Complete a placement check on this account to save your CGPA and active backlogs."
          : result.note}
      </p>
      <div className="drive-criteria">
        {criteria.map(({ criterion, actual, required, met }) => {
          const Icon =
            met == null ? CircleMinus : met ? CheckCircle2 : CircleAlert;
          return (
            <div className="drive-criterion" key={criterion}>
              <strong>{academic[criterion]}</strong>
              <span>
                {criterion === "cgpa" ? "Minimum" : "Maximum"} {required} ·
                Yours {actual ?? "not recorded"}
              </span>
              <b className={met ? "drive-met" : "drive-review"}>
                <Icon size={17} aria-hidden="true" />
                {met == null ? "Required" : met ? "Met" : "Not met"}
              </b>
            </div>
          );
        })}
      </div>
      {incomplete && (
        <button className="button-primary" onClick={onPlacementCheck}>
          {noProfile ? "Complete placement check" : "Update placement check"}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
      {skills.length > 0 && (
        <div className="drive-skills">
          <h4>Recommended skills</h4>
          <p>These skills are optional. They do not affect eligibility.</p>
          {matches.length > 0 && (
            <div className="tags">
              {matches.map((skill) => (
                <span key={skill.criterion}>
                  {skill.criterion} ·{" "}
                  {skill.sources?.join(" and ") || "Placement check"}
                </span>
              ))}
            </div>
          )}
          {unlisted.length > 0 && (
            <p>
              <strong>
                {skills.every((c) => c.met == null)
                  ? "Suggested for this role"
                  : "Not listed in your records"}
              </strong>
              {" · "}
              {unlisted.join(", ")}
            </p>
          )}
        </div>
      )}
      {!incomplete && result.status !== "Eligible" && (
        <button className="button-secondary" onClick={onPlacementCheck}>
          Update placement check
        </button>
      )}
    </div>
  );
}

export default function DriveEligibility({
  drive,
  autoCheck,
  onPlacementCheck,
}) {
  const [result, setResult] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const { busy, error, run } = useAction();
  const container = useRef(null);
  const checked = useRef(false);
  const path = "/drives/" + drive.id;

  function check() {
    run(async () => {
      setResult(null);
      setResult(await api(path + "/eligibility"));
    });
  }
  useEffect(() => {
    if (!autoCheck || checked.current) return;
    checked.current = true;
    container.current.focus();
    check();
  }, [autoCheck]);

  function apply() {
    run(async () => {
      await post(path + "/apply", {});
      setSubmitted(true);
    });
  }
  return (
    <div
      className="drive-eligibility"
      ref={container}
      tabIndex={-1}
      aria-live="polite"
    >
      {submitted || result?.application_stage ? (
        <div role="status">
          <strong>Application submitted</strong>
          <p>
            Current stage · {result?.application_stage || "Applied"}. Track it
            in My applications.
          </p>
        </div>
      ) : (
        <>
          <button className="button-secondary" disabled={busy} onClick={check}>
            {busy && !result ? "Checking…" : "Check eligibility"}
          </button>
          <Alert message={error} />
          {result && (
            <>
              <EligibilityDetails
                result={result}
                onPlacementCheck={() => onPlacementCheck(drive)}
              />
              {result.accepting_applications === false ? (
                <p>Applications have closed for this drive.</p>
              ) : (
                result.status === "Eligible" && (
                  <button
                    className="button-primary"
                    disabled={busy}
                    onClick={apply}
                  >
                    {busy ? "Applying…" : "Apply"}
                  </button>
                )
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
