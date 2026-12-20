import React, { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  FolderCheck,
} from "lucide-react";
import {
  Alert,
  Heading,
  post,
  useAction,
  useLoad,
} from "../../components/WorkspaceTools";
import { Select, Load, Panel, roles } from "./ReadinessTools";

export function Portfolio() {
  const load = useLoad("/career-portfolio"),
    action = useAction();
  return (
    <>
      <Heading title="Career portfolio">
        Review your assessment records and self-reported progress.
      </Heading>
      <Panel title="Your portfolio" icon={FolderCheck}>
        <Load load={load}>
          <p>{load.data?.note}</p>
          <h3>Assessment records</h3>
          {load.data?.certificates?.length ? (
            load.data.certificates.map((r) => (
              <p key={r.public_code}>
                {r.topic} · {new Date(r.issued_at).toLocaleDateString()}
              </p>
            ))
          ) : (
            <p>No certificates yet.</p>
          )}
          <h3>Roadmap achievements</h3>
          {load.data?.roadmaps?.length ? (
            load.data.roadmaps.map((r, i) => (
              <p key={i}>
                {r.role} · {r.completed}/{r.tasks} tasks complete ·
                self-reported
              </p>
            ))
          ) : (
            <p>No roadmaps yet.</p>
          )}
          <h3>Learning achievements</h3>
          {load.data?.lessons?.length ? (
            load.data.lessons.map((r, i) => (
              <p key={i}>{r.title || "Learning resource"} · self-reported</p>
            ))
          ) : (
            <p>No completed lessons yet.</p>
          )}
          <Alert message={action.error} />
          <label className="answer">
            <input
              type="checkbox"
              checked={Boolean(load.data?.sharing)}
              disabled={action.busy}
              onChange={(e) => {
                const enabled = e.target.checked;
                action.run(async () => {
                  await post("/career-sharing", { enabled });
                  load.reload();
                });
              }}
            />
            Share certificate topics and your name with recruiters in your
            assigned cohort
          </label>
        </Load>
      </Panel>
    </>
  );
}
export function Jobs({ setPage }) {
  const load = useLoad("/job-recommendations");
  return (
    <>
      <Heading title="Job recommendations">
        Explore published placement drives using your saved profile.
      </Heading>
      <Panel title="Published opportunities" icon={BookOpen}>
        <Load load={load}>
          <p>{load.data?.note}</p>
          {load.data?.drives?.length ? (
            load.data.drives.map((d) => (
              <article className="workspace-record" key={d.id}>
                <h3>
                  {d.title} · {d.company}
                </h3>
                <p>
                  {d.role} · Deadline {d.deadline} · {d.eligibility}
                </p>
                <p>
                  Matched skills{" "}
                  {d.skills
                    .filter((s) => s.met)
                    .map((s) => s.criterion)
                    .join(", ") || "None recorded"}
                </p>
              </article>
            ))
          ) : (
            <p>No open drives are published yet.</p>
          )}
          <button
            className="button-secondary"
            onClick={() => setPage("Placement drives")}
          >
            Open placement drives
          </button>
        </Load>
      </Panel>
    </>
  );
}
export function Schedule() {
  const load = useLoad("/interview-schedule"),
    action = useAction();
  const [role, setRole] = useState(roles[0]),
    [time, setTime] = useState("");
  return (
    <>
      <Heading title="Interview schedule">
        Plan a personal practice session. Times are shown in your local
        timezone.
      </Heading>
      <Panel title="Schedule practice" icon={CalendarDays}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              await post("/interview-schedule", {
                role,
                starts_at: new Date(time).toISOString(),
              });
              setTime("");
              load.reload();
            });
          }}
        >
          <Select
            label="Target role"
            value={role}
            values={roles}
            onChange={setRole}
          />
          <label>
            Local date and time
            <input
              type="datetime-local"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
          <Alert message={action.error} />
          <button className="button-primary" disabled={action.busy}>
            Save schedule
          </button>
        </form>
        <Load load={load}>
          <h3>Planned sessions</h3>
          {load.data?.sessions?.length ? (
            load.data.sessions.map((s) => (
              <article className="workspace-record" key={s.id}>
                <p>
                  {s.role} · {new Date(s.starts_at).toLocaleString()} ·{" "}
                  {s.status}
                </p>
                {s.status === "planned" && (
                  <button
                    className="button-secondary"
                    disabled={action.busy}
                    onClick={() =>
                      action.run(async () => {
                        await post("/interview-schedule/" + s.id + "/cancel");
                        load.reload();
                      })
                    }
                  >
                    Cancel session
                  </button>
                )}
              </article>
            ))
          ) : (
            <p>No sessions scheduled.</p>
          )}
        </Load>
      </Panel>
    </>
  );
}
export function Preferences() {
  const load = useLoad("/notification-preferences"),
    action = useAction();
  const [preference, setPreference] = useState(null);
  return (
    <>
      <Heading title="Email preferences">
        Manage your notification preference.
      </Heading>
      <Panel title="Email updates" icon={CheckCircle2}>
        <Load load={load}>
          <p>
            Email delivery is disabled. Opt-in records a preference and creates
            private previews for new updates.
          </p>
          <label className="answer">
            <input
              type="checkbox"
              checked={preference ?? Boolean(load.data?.email_opt_in)}
              disabled={action.busy}
              onChange={(e) => {
                const email_opt_in = e.target.checked;
                setPreference(email_opt_in);
                action.run(async () => {
                  try {
                    const saved = await post("/notification-preferences", {
                      email_opt_in,
                    });
                    setPreference(saved.email_opt_in);
                    load.reload();
                  } catch (error) {
                    setPreference(null);
                    throw error;
                  }
                });
              }}
            />{" "}
            Opt in to email updates
          </label>
          <Alert message={action.error} />
        </Load>
      </Panel>
    </>
  );
}
