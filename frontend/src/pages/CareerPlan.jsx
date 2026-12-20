import React, { useEffect, useState } from "react";
import {
  ArrowRight, BookOpenCheck, BriefcaseBusiness, CheckCircle2, Compass,
  Lightbulb, LoaderCircle, Target, TrendingUp,
} from "lucide-react";
import { api } from "../api";
import { asPercent } from "../components/StudentMeters";
import PredictionNotice from "../components/PredictionNotice";

const icons = {
  Academics: BookOpenCheck,
  Experience: BriefcaseBusiness,
  Aptitude: Target,
  Communication: Target,
  Projects: Lightbulb,
};

export default function CareerPlan({ setPage }) {
  const [record, setRecord] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/students")
      .then((data) => setRecord(data.students?.[0] || null))
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);

  const estimate = asPercent(record?.probability);
  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">YOUR NEXT STEPS</span>
          <h1>Career plan</h1>
          <p>Practical ways to strengthen your placement readiness.</p>
        </div>
        <button className="button-secondary" onClick={() => setPage("Placement check")}>
          <Target size={16} /> Update my check
        </button>
      </div>
      {error && <div className="inline-error" role="alert">{error}</div>}
      {busy ? (
        <div className="career-loading" role="status"><LoaderCircle size={20} /> Loading your recommendations…</div>
      ) : record ? (
        <>
          <section className="career-hero">
            <div className="career-hero-icon"><Compass size={24} /></div>
            <div>
              <span className="career-kicker">PERSONALIZED FROM YOUR LATEST CHECK</span>
              <h2>{record.prediction === "Placed" ? "Keep your momentum going" : "Build your next opportunity"}</h2>
              <p>{estimate == null ? "Estimate unavailable." : `Your model estimate is ${estimate}%.`} These suggestions focus on practical next steps.</p>
              <PredictionNotice record={record} compact />
            </div>
          </section>
          <div className="recommendation-heading">
            <div><span className="eyebrow">ACTION PLAN</span><h2>{record.recommendations?.length || 0} focused next steps</h2></div>
            <span className="career-stamp"><CheckCircle2 size={15} /> Small consistent steps count</span>
          </div>
          <div className="recommendation-list">
            {(record.recommendations || []).map((item, index) => {
              const Icon = icons[item.category] || TrendingUp;
              return (
                <article className="recommendation-card" key={`${item.title}-${index}`}>
                  <span className={`recommendation-icon rec-${index % 4}`}><Icon size={19} /></span>
                  <div className="recommendation-copy">
                    <div className="recommendation-meta"><span>{item.category}</span><i className={`priority priority-${(item.priority || "medium").toLowerCase()}`}>{item.priority}</i></div>
                    <h3>{item.title}</h3><p>{item.detail}</p>
                  </div>
                  <span className="recommendation-number">{String(index + 1).padStart(2, "0")}</span>
                </article>
              );
            })}
          </div>
          <button className="career-cta" onClick={() => setPage("Placement check")}>
            Recheck after you make progress <ArrowRight size={16} />
          </button>
        </>
      ) : !error && (
        <section className="career-empty">
          <span><Compass size={25} /></span>
          <h2>Your plan starts with a placement check</h2>
          <p>Enter your academic marks, skills, projects and experience to suggest practical next steps.</p>
          <button className="button-primary" onClick={() => setPage("Placement check")}>
            Start placement check <ArrowRight size={16} />
          </button>
        </section>
      )}
    </>
  );
}
