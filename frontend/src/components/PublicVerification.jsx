import React, { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { post, useAction, Alert } from "./WorkspaceTools";

export default function PublicVerification({ onClose }) {
  const [code, setCode] = useState(""),
    [holder, setHolder] = useState(""),
    [result, setResult] = useState(null);
  const action = useAction();
  return (
    <main className="auth-page auth-page--split public-verify">
      <section className="auth-side">
        <div className="auth-box">
          <h1>Verify a GradPath record</h1>
          <p>
            Unproctored assessment records cannot establish identity or provide
            external accreditation.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setResult(null);
              action.setError("");
              action.run(async () =>
                setResult(
                  await post("/certificates/verify", {
                    code: code.trim(),
                    holder,
                  }),
                ),
              );
            }}
          >
            <label className="auth-field">
              <span>Record code</span>
              <div>
                <input
                  required
                  maxLength={32}
                  value={code}
                  disabled={action.busy}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setResult(null);
                    action.setError("");
                  }}
                />
              </div>
            </label>
            <label className="auth-field">
              <span>Claimed holder name</span>
              <div>
                <input
                  required
                  maxLength={100}
                  value={holder}
                  disabled={action.busy}
                  onChange={(e) => {
                    setHolder(e.target.value);
                    setResult(null);
                    action.setError("");
                  }}
                />
              </div>
            </label>
            <Alert message={action.error} />
            <button className="auth-submit" disabled={action.busy}>
              <ShieldCheck size={17} /> Verify record
            </button>
          </form>
          {result && (
            <p role="status">
              {result.match
                ? `Match · ${result.topic} · ${new Date(result.issued_at).toLocaleDateString()}`
                : "No matching record found."}
            </p>
          )}
          <button className="button-secondary" onClick={onClose}>
            Back to sign in
          </button>
        </div>
      </section>
    </main>
  );
}
