import React, { useState } from "react";
import {
  ArrowRight,
  BrainCircuit,
  GraduationCap,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { api, saveSession } from "../api";
import PublicVerification from "../components/PublicVerification";
export default function AuthPage({ onAuth }) {
  const [verifying, setVerifying] = useState(false);
  const [mode, setMode] = useState("login"),
    [workspace, setWorkspace] = useState("student"),
    [form, setForm] = useState({
      name: "",
      email: "",
      password: "",
      admin_code: "",
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  function put(k, v) {
    setForm((x) => ({ ...x, [k]: v }));
  }
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await api(`/auth/${mode === "login" ? "login" : "signup"}`, {
        method: "POST",
        body: JSON.stringify(form),
      });
      saveSession(data);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (verifying) return <PublicVerification onClose={() => setVerifying(false)} />;
  return (
    <main className="auth-page auth-page--split">
      <section className="auth-art" aria-label="About GradPath">
        <div className="auth-brand">
          <span>
            <GraduationCap size={22} />
          </span>
          GradPath<span className="brand-dot">.</span>
        </div>
        <div className="art-copy">
          <div className="art-kicker">
            <Sparkles size={15} /> YOUR NEXT CHAPTER STARTS HERE
          </div>
          <h1>
            Make your <br />
            potential <em>visible.</em>
          </h1>
          <p>
            One clear view of where you are, where you’re going, and what comes
            next.
          </p>
          <div className="art-card">
            <div className="art-card-icon">
              <BrainCircuit size={21} />
            </div>
            <span>
              <b>Placement readiness</b>
              <small>Personalized insight, built around you.</small>
            </span>
            <ArrowRight size={17} />
          </div>
        </div>
        <div className="art-bottom">STUDENT SUCCESS, WITH CLARITY</div>
      </section>
      <section className="auth-side">
        <div className="auth-box">
          {mode === "login" && (
            <div
              className="auth-role-switch"
              role="group"
              aria-label="Choose your workspace"
            >
              <button
                type="button"
                aria-pressed={workspace === "student"}
                className={workspace === "student" ? "active" : ""}
                onClick={() => setWorkspace("student")}
              >
                <GraduationCap size={16} />
                Student
              </button>
              <button
                type="button"
                aria-pressed={workspace === "officer"}
                className={workspace === "officer" ? "active" : ""}
                onClick={() => setWorkspace("officer")}
              >
                <ShieldCheck size={16} />
                Placement Officer
              </button>
            </div>
          )}
          <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="auth-sub">
            {mode === "login"
              ? "Access your placement readiness score, simulator, and active drives."
              : "Set up your student profile in just a moment."}
          </p>
          {mode === "login" && (
            <div className="auth-access-card">
              <div className="auth-access-heading">
                <span>
                  <Sparkles size={14} /> YOUR WORKSPACE INCLUDES
                </span>
                <small>Secure sign-in</small>
              </div>
              <div className="auth-access-items">
                {(workspace === "student"
                  ? ["Readiness", "Career tools", "Drives"]
                  : ["Student insights", "Drives", "Models"]
                ).map((item) => (
                  <span key={item}>
                    <BrainCircuit size={14} />
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}
          <form onSubmit={submit}>
            {mode === "signup" && (
              <label className="auth-field">
                <span>Full name</span>
                <div>
                  <UserRound size={17} />
                  <input
                    required
                    autoComplete="name"
                    value={form.name}
                    onChange={(e) => put("name", e.target.value)}
                    placeholder="Your name"
                  />
                </div>
              </label>
            )}
            <label className="auth-field">
              <span>Institutional email</span>
              <div>
                <Mail size={17} />
                <input
                  required
                  type="email"
                  autoComplete="username"
                  value={form.email}
                  onChange={(e) => put("email", e.target.value)}
                  placeholder="you@college.edu"
                />
              </div>
            </label>
            <label className="auth-field">
              <span>Password</span>
              <div>
                <LockKeyhole size={17} />
                <input
                  required
                  minLength={mode === "signup" ? 12 : 1}
                  maxLength="128"
                  type="password"
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={form.password}
                  onChange={(e) => put("password", e.target.value)}
                  placeholder={
                    mode === "signup"
                      ? "At least 12 characters"
                      : "Your password"
                  }
                />
              </div>
            </label>
            {mode === "signup" && (
              <details className="admin-setup">
                <summary>Administrator account setup</summary>
                <label className="auth-field">
                  <span>Private setup code</span>
                  <div>
                    <ShieldCheck size={17} />
                    <input
                      value={form.admin_code}
                      onChange={(e) => put("admin_code", e.target.value)}
                      placeholder="Optional admin code"
                    />
                  </div>
                </label>
                <small>
                  Only use the code provided by your system administrator.
                </small>
              </details>
            )}
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <button className="auth-submit" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? `Sign in as ${workspace === "student" ? "Student" : "Placement Officer"}`
                  : "Create account"}
              <ArrowRight size={17} />
            </button>
          </form>
          <div className="auth-switch">
            {mode === "login"
              ? "New to GradPath AI?"
              : "Already have an account?"}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError("");
              }}
            >
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </div>
          {mode === "signup" && (
            <div className="auth-privacy">
              <ShieldCheck size={15} />
              Workspace access is verified securely at sign-in.
            </div>
          )}
          <button type="button" className="text-action" onClick={() => setVerifying(true)}>Verify a certificate record</button>
        </div>
      </section>
    </main>
  );
}
