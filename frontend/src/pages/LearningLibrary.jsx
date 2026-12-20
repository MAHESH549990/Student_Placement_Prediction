import React, { useState } from "react";
import {
  BookOpen,
  Download,
  FileText,
  Link,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { ProgressBar } from "../components/StudentMeters";
import { download } from "../api";
import {
  Alert,
  Heading,
  post,
  Title,
  useAction,
  useLoad,
} from "../components/WorkspaceTools";

const empty = {
  title: "",
  topic: "",
  description: "",
  level: "Beginner",
  status: "draft",
  url: "",
  role: "",
  outcomes: [],
  references: [],
};

function ResourceEditor({ initial, onSave, onCancel, busy, roles }) {
  const [form, setForm] = useState(initial || empty);
  const [outcomes, setOutcomes] = useState(
    (initial?.outcomes || []).join("\n"),
  );
  const [references, setReferences] = useState(
    (initial?.references || []).join("\n"),
  );
  const [file, setFile] = useState(null);
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  function submit(e) {
    e.preventDefault();
    const body = new FormData();
    for (const k of [
      "title",
      "topic",
      "description",
      "level",
      "status",
      "url",
      "role",
    ])
      body.append(k, form[k] || "");
    body.append(
      "outcomes",
      JSON.stringify(
        outcomes
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    );
    body.append(
      "references",
      JSON.stringify(
        references
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    );
    if (file) body.append("pdf", file);
    onSave(body, initial?.id);
  }
  return (
    <form className="library-editor" onSubmit={submit}>
      <div className="library-fields">
        <label>
          Resource title
          <input
            required
            maxLength={120}
            value={form.title}
            onChange={(e) => change("title", e.target.value)}
            placeholder="Full stack development fundamentals"
          />
        </label>
        <label>
          Topic
          <input
            required
            maxLength={80}
            value={form.topic}
            onChange={(e) => change("topic", e.target.value)}
            placeholder="Full stack development"
          />
        </label>
        <label>
          Level
          <select
            value={form.level}
            onChange={(e) => change("level", e.target.value)}
          >
            {["Beginner", "Intermediate", "Advanced"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Publication status
          <select
            value={form.status}
            onChange={(e) => change("status", e.target.value)}
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label>
          Roadmap role <small>Optional</small>
          <select
            value={form.role || ""}
            onChange={(e) => change("role", e.target.value)}
          >
            <option value="">Any role</option>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Description
        <textarea
          required
          maxLength={1500}
          value={form.description}
          onChange={(e) => change("description", e.target.value)}
          placeholder="What will students learn?"
        />
      </label>
      <label>
        Learning outcomes <small>One outcome per line, up to 12</small>
        <textarea
          value={outcomes}
          onChange={(e) => setOutcomes(e.target.value)}
          placeholder="Build a REST API and connect it to a React interface"
        />
      </label>
      <div className="library-fields">
        <label>
          Reference link (HTTPS)
          <input
            type="url"
            maxLength={500}
            value={form.url}
            onChange={(e) => change("url", e.target.value)}
            placeholder="https://..."
          />
        </label>
        <label>
          PDF attachment{" "}
          <small>
            {initial?.has_pdf
              ? "Existing PDF is kept unless replaced"
              : "Up to 4 MB"}
          </small>
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setFile(e.target.files[0] || null)}
          />
        </label>
      </div>
      <label>
        Additional reference links{" "}
        <small>One HTTPS link per line, up to 10</small>
        <textarea
          value={references}
          onChange={(e) => setReferences(e.target.value)}
          placeholder="https://..."
        />
      </label>
      <p>
        Add a PDF or at least one reference link. Publish when the material is
        ready for students.
      </p>
      <div className="library-actions">
        <button className="button-primary" disabled={busy}>
          {busy ? "Saving…" : "Save resource"}
        </button>
        <button type="button" className="button-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function LearningLibrary({ admin = false }) {
  const load = useLoad("/learning-resources"),
    starters = useLoad(admin ? null : "/learning-starters"),
    roles = useLoad("/roles"),
    { run, busy, error, setError } = useAction();
  const [editing, setEditing] = useState(null),
    [search, setSearch] = useState(""),
    [notice, setNotice] = useState("");
  const [level, setLevel] = useState("All"),
    [page, setPage] = useState(0);
  const rows = (load.data?.resources || []).filter(
    (r) =>
      (level === "All" || r.level === level) &&
      `${r.title} ${r.topic} ${r.level}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const materials = load.data?.resources || [],
    completed = materials.filter((r) => r.completed).length;
  const pageSize = 9,
    currentPage = Math.min(
      page,
      Math.max(0, Math.ceil(rows.length / pageSize) - 1),
    );
  function save(body, id) {
    run(async () => {
      await post(
        "/admin/learning-resources" + (id ? "/" + id : ""),
        body,
        id ? "PATCH" : "POST",
      );
      setEditing(null);
      setNotice("Learning resource saved.");
      setSearch("");
      setLevel("All");
      setPage(0);
      load.reload();
    });
  }
  function complete(r) {
    run(async () => {
      await post(
        "/learning-resources/" + r.id + "/completion",
        { completed: !r.completed },
        "PATCH",
      );
      setNotice(
        r.completed ? "Marked as not completed." : "Learning progress saved.",
      );
      load.reload();
    });
  }
  return (
    <>
      <Heading
        title={admin ? "Learning resources" : "Learning library"}
        section={admin ? "Placement office" : "Career preparation"}
      >
        {admin
          ? "Publish lessons, PDFs and reference links for students."
          : "Explore lessons and track the materials you have completed."}
      </Heading>
      {!admin && !!materials.length && (
        <section className="panel library-progress">
          <div>
            <span className="eyebrow">YOUR LEARNING</span>
            <h2>Lesson progress</h2>
          </div>
          <b>
            {completed} of {materials.length} complete
          </b>
          <ProgressBar
            label="Lessons completed"
            value={Math.round((100 * completed) / materials.length)}
          />
        </section>
      )}
      <section className="panel library-panel">
        <div className="library-toolbar">
          <Title icon={BookOpen}>Learning materials</Title>
          {admin && !editing && (
            <button
              className="button-primary"
              onClick={() => {
                setEditing({});
                setNotice("");
                setError("");
              }}
            >
              <Plus size={17} /> Add resource
            </button>
          )}
        </div>
        {editing && (
          <ResourceEditor
            key={editing.id || "new"}
            initial={editing.id ? editing : undefined}
            onSave={save}
            onCancel={() => setEditing(null)}
            busy={busy}
            roles={Object.keys(roles.data?.roles || {})}
          />
        )}
        <div className="library-filters">
          <label className="library-search">
            <Search size={18} />
            <input
              aria-label="Search learning materials"
              placeholder="Search by title or topic"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label>
            Level
            <select
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setPage(0);
              }}
            >
              {["All", "Beginner", "Intermediate", "Advanced"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <Alert message={load.error} retry={load.reload} />
        <Alert message={error} />
        {notice && (
          <p className="success" role="status">
            {notice}
          </p>
        )}
        {load.pending ? (
          <p role="status">Loading materials…</p>
        ) : !rows.length ? (
          <p>
            {search
              ? "No matching materials."
              : admin
                ? "Add your first resource to start the library."
                : "No published materials yet. Check back after your placement office publishes lessons."}
          </p>
        ) : (
          <>
            <div className="library-grid">
              {rows
                .slice(currentPage * pageSize, (currentPage + 1) * pageSize)
                .map((r) => (
                  <article className="library-card" key={r.id}>
                    <div className="library-tags">
                      <span>{r.topic}</span>
                      <span>{r.level}</span>
                      {admin && <span>{r.status}</span>}
                      {!admin && r.completed && <span>Completed</span>}
                    </div>
                    <h3>{r.title}</h3>
                    <p>{r.description}</p>
                    {!!r.outcomes?.length && (
                      <>
                        <b>Learning outcomes</b>
                        <ul>
                          {r.outcomes.map((o, i) => (
                            <li key={i}>{o}</li>
                          ))}
                        </ul>
                      </>
                    )}
                    <div className="library-actions">
                      {r.has_pdf && (
                        <button
                          className="button-secondary"
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              download(
                                "/learning-resources/" + r.id + "/pdf",
                                "learning-material.pdf",
                              ),
                            )
                          }
                        >
                          <Download size={16} /> PDF
                        </button>
                      )}
                      {r.url && (
                        <a
                          className="button-secondary"
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Link size={16} /> Reference
                        </a>
                      )}
                      {(r.references || []).map((url, i) => (
                        <a
                          key={url}
                          className="button-secondary"
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Link size={16} /> Link {i + 1}
                        </a>
                      ))}
                      {admin ? (
                        <button
                          className="button-secondary"
                          onClick={() => {
                            setEditing(r);
                            setNotice("");
                            window.scrollTo(0, 0);
                          }}
                        >
                          <Pencil size={16} /> Edit
                        </button>
                      ) : (
                        <button
                          className="button-secondary"
                          disabled={busy}
                          onClick={() => complete(r)}
                        >
                          <FileText size={16} />{" "}
                          {r.completed ? "Mark incomplete" : "Mark complete"}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
            </div>
            <div className="library-pagination">
              <button
                className="button-secondary"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Previous
              </button>
              <span>
                Page {currentPage + 1} of {Math.ceil(rows.length / pageSize)} ·{" "}
                {rows.length} materials
              </span>
              <button
                className="button-secondary"
                disabled={(currentPage + 1) * pageSize >= rows.length}
                onClick={() => setPage(currentPage + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </section>
      {!admin && (
        <section className="panel library-panel">
          <Title icon={BookOpen}>Study references</Title>
          <p>Curated documentation to supplement your published lessons.</p>
          <Alert message={starters.error} retry={starters.reload} />
          {starters.pending ? (
            <p role="status">Loading references…</p>
          ) : (
            <div className="workspace-actions">
              {starters.data?.resources?.map((r) => (
                <a
                  key={r.topic}
                  className="button-secondary"
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Link size={16} /> {r.topic}
                </a>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
