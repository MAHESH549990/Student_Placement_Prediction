import React, { useState } from "react";
import {
  Archive,
  ClipboardList,
  Download,
  Pencil,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import {
  Alert,
  Heading,
  post,
  Title,
  useAction,
  useLoad,
} from "../components/WorkspaceTools";

function Editor({ row, busy, save, cancel }) {
  const [options, setOptions] = useState(row?.options || ["", "", "", ""]);
  function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    save(
      {
        category: f.get("category").trim(),
        group: f.get("group"),
        difficulty: f.get("difficulty"),
        question: f.get("question"),
        options,
        answer: Number(f.get("answer")),
        explanation: f.get("explanation"),
      },
      row?.id,
    );
  }
  return (
    <form className="library-editor" onSubmit={submit}>
      <h3>{row ? "Edit question" : "Create question"}</h3>
      <div className="library-fields">
        <label>
          Topic
          <input
            name="category"
            required
            maxLength={40}
            defaultValue={row?.category}
            placeholder="e.g. Data structures"
          />
        </label>
        <label>
          Group
          <select
            name="group"
            aria-label="Question group"
            defaultValue={row?.group || "Aptitude"}
          >
            <option>Aptitude</option>
            <option>Technical</option>
          </select>
        </label>
        <label>
          Difficulty
          <select
            name="difficulty"
            aria-label="Question difficulty"
            defaultValue={row?.difficulty || "Easy"}
          >
            <option>Easy</option>
            <option>Medium</option>
            <option>Hard</option>
          </select>
        </label>
      </div>
      <label>
        Question
        <textarea
          name="question"
          required
          minLength={5}
          maxLength={500}
          defaultValue={row?.question}
        />
      </label>
      <div className="library-fields">
        {options.map((o, i) => (
          <label key={i}>
            Option {i + 1}
            <input
              required
              maxLength={200}
              value={o}
              onChange={(e) =>
                setOptions((a) =>
                  a.map((v, n) => (n === i ? e.target.value : v)),
                )
              }
            />
          </label>
        ))}
      </div>
      <label>
        Correct option
        <select name="answer" defaultValue={row?.answer ?? 0}>
          {options.map((_, i) => (
            <option key={i} value={i}>
              Option {i + 1}
            </option>
          ))}
        </select>
      </label>
      <label>
        Explanation
        <textarea
          name="explanation"
          required
          minLength={5}
          maxLength={1000}
          defaultValue={row?.explanation}
        />
      </label>
      <div className="library-actions">
        <button className="button-primary" disabled={busy}>
          Save question
        </button>
        <button type="button" className="button-secondary" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function QuestionBank() {
  const load = useLoad("/admin/questions"),
    { run, busy, error, setError } = useAction();
  const [editing, setEditing] = useState(null),
    [search, setSearch] = useState(""),
    [notice, setNotice] = useState("");
  const [group, setGroup] = useState("All"),
    [level, setLevel] = useState("All"),
    [page, setPage] = useState(0);
  const [csv, setCsv] = useState(null);
  const rows = (load.data?.questions || []).filter(
    (r) =>
      (group === "All" || r.group === group) &&
      (level === "All" || r.difficulty === level) &&
      `${r.category} ${r.question} ${r.difficulty}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const pageSize = 9,
    currentPage = Math.min(
      page,
      Math.max(0, Math.ceil(rows.length / pageSize) - 1),
    );
  function save(data, id) {
    run(async () => {
      await post(
        "/admin/questions" + (id ? "/" + id : ""),
        data,
        id ? "PATCH" : "POST",
      );
      setEditing(null);
      setNotice("Question saved.");
      setSearch("");
      setGroup("All");
      setLevel("All");
      setPage(0);
      load.reload();
    });
  }
  function archive(r) {
    run(async () => {
      await post(
        "/admin/questions/" + r.id,
        { archived: !r.archived },
        "PATCH",
      );
      setNotice(r.archived ? "Question restored." : "Question archived.");
      load.reload();
    });
  }
  function template() {
    const csv =
      "category,group,difficulty,question,option1,option2,option3,option4,answer,explanation\nData structures,Technical,Easy,Which structure uses FIFO?,Queue,Stack,Heap,Tree,1,A queue removes the oldest item first.\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "question-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function importCsv(e) {
    e.preventDefault();
    if (!csv) return;
    const formElement = e.currentTarget;
    const form = new FormData();
    form.append("file", csv);
    run(async () => {
      const result = await post("/admin/questions/import", form);
      setNotice(
        `${result.imported} ${result.imported === 1 ? "question" : "questions"} imported.`,
      );
      setCsv(null);
      formElement.reset();
      setSearch("");
      setGroup("All");
      setLevel("All");
      setPage(0);
      load.reload();
    });
  }
  return (
    <>
      <Heading title="Question bank" section="Placement office">
        Create, edit and archive aptitude and technical questions for student
        tests.
      </Heading>
      <section className="panel library-panel">
        <div className="library-toolbar">
          <Title icon={ClipboardList}>Questions</Title>
          {!editing && (
            <button
              className="button-primary"
              onClick={() => {
                setEditing({});
                setError("");
                setNotice("");
              }}
            >
              <Plus size={17} /> Add question
            </button>
          )}
        </div>
        <details className="library-import">
          <summary>Import questions from CSV</summary>
          <form onSubmit={importCsv}>
            <p>
              Use the template for up to 250 questions per file. Answer numbers
              run from 1 to 4.
            </p>
            <button
              type="button"
              className="button-secondary"
              onClick={template}
            >
              <Download size={16} /> Download template
            </button>
            <label>
              CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                required
                onChange={(e) => setCsv(e.target.files[0] || null)}
              />
            </label>
            <button className="button-primary" disabled={busy || !csv}>
              <Upload size={16} /> Import CSV
            </button>
          </form>
        </details>
        {editing && (
          <Editor
            key={editing.id || "new"}
            row={editing.id ? editing : null}
            busy={busy}
            save={save}
            cancel={() => setEditing(null)}
          />
        )}
        <div className="library-filters">
          <label className="library-search">
            <Search size={18} />
            <input
              aria-label="Search questions"
              placeholder="Search topic or question"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label>
            Group
            <select
              aria-label="Filter group"
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                setPage(0);
              }}
            >
              {["All", "Aptitude", "Technical"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Difficulty
            <select
              aria-label="Filter difficulty"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setPage(0);
              }}
            >
              {["All", "Easy", "Medium", "Hard"].map((v) => (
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
          <p>Loading questions…</p>
        ) : !rows.length ? (
          <p>No matching questions.</p>
        ) : (
          <>
            <div className="library-grid">
              {rows
                .slice(currentPage * pageSize, (currentPage + 1) * pageSize)
                .map((r) => (
                  <article className="library-card" key={r.id}>
                    <div className="library-tags">
                      <span>{r.category}</span>
                      <span>{r.difficulty}</span>
                      {r.archived && <span>Archived</span>}
                    </div>
                    <h3>{r.question}</h3>
                    <p>Answer · {r.options[r.answer]}</p>
                    <p>{r.explanation}</p>
                    <div className="library-actions">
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
                      <button
                        className="button-secondary"
                        disabled={busy}
                        onClick={() => archive(r)}
                      >
                        <Archive size={16} />{" "}
                        {r.archived ? "Restore" : "Archive"}
                      </button>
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
                {rows.length} questions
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
    </>
  );
}
