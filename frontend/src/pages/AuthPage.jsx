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
export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState("login"),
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
  return (
    <div className="auth-page">
      <section className="auth-art">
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
        <div className="art-bottom">
          <span>STUDENT SUCCESS, WITH CLARITY</span>
        </div>
      </section>
      <section className="auth-side">
        <div className="auth-box">
          <div className="auth-mobile-brand">
            <GraduationCap /> GradPath
          </div>
          <span className="auth-overline">
            {mode === "login" ? "WELCOME BACK" : "GET STARTED"}
          </span>
          <h2>
            {mode === "login" ? "Sign in to your space" : "Create your account"}
          </h2>
          <p className="auth-sub">
            {mode === "login"
              ? "Your placement journey, right where you left it."
              : "Set up your student profile in just a moment."}
          </p>
          <form onSubmit={submit}>
            {mode === "signup" && (
              <label className="auth-field">
                <span>Full name</span>
                <div>
                  <UserRound size={17} />
                  <input
                    required
                    value={form.name}
                    onChange={(e) => put("name", e.target.value)}
                    placeholder="Your name"
                  />
                </div>
              </label>
            )}
            <label className="auth-field">
              <span>Email address</span>
              <div>
                <Mail size={17} />
                <input
                  required
                  type="email"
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
            {error && <div className="auth-error">{error}</div>}
            <button className="auth-submit" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
              <ArrowRight size={17} />
            </button>
          </form>
          <div className="auth-switch">
            {mode === "login" ? "New to GradPath?" : "Already have an account?"}
            <button
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError("");
              }}
            >
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </div>
          <div className="auth-privacy">
            <ShieldCheck size={15} />
            Your account and student records are private.
          </div>
        </div>
      </section>
    </div>
  );
}
