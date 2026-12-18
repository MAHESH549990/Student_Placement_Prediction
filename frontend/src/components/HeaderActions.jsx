import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  Copy,
  LogOut,
  Mail,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { useLoad } from "./WorkspaceTools";
import NotificationList from "./NotificationList";

function Profile({ user, onLogout }) {
  const [copy, setCopy] = useState("");
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  async function copyId() {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopy("Copied");
    } catch {
      setCopy("Select the ID to copy it manually.");
    }
  }

  return (
    <div className="account-details">
      <div className="account-identity">
        <span aria-hidden="true">{initials}</span>
        <div>
          <strong>{user.name}</strong>
          <small>
            <ShieldCheck size={15} />
            {user.role === "admin" ? "Administrator" : "Student"}
          </small>
        </div>
      </div>
      <div className="account-field">
        <span>Email address</span>
        <div>
          <Mail size={16} />
          {user.email}
        </div>
      </div>
      {user.id && (
        <div className="account-field">
          <span>Account ID</span>
          <div>
            <code>{user.id}</code>
            <button
              className="header-mini"
              aria-label="Copy account ID"
              title="Copy account ID"
              onClick={copyId}
            >
              {copy === "Copied" ? <Check size={17} /> : <Copy size={17} />}
            </button>
          </div>
          <small role="status">{copy}</small>
        </div>
      )}
      <button className="profile-signout" onClick={onLogout}>
        <LogOut size={17} /> Sign out
      </button>
    </div>
  );
}

export default function HeaderActions({ user, setPage, onLogout }) {
  const [open, setOpen] = useState(null);
  const wrap = useRef(null);
  const panel = useRef(null);
  const bell = useRef(null);
  const profile = useRef(null);
  const inbox = useLoad("/notifications");
  const { reload } = inbox;
  const unread =
    inbox.data?.notifications.filter((n) => !n.read_at).length || 0;
  const admin = user.role === "admin";
  const showingInbox = open === "notifications";

  useEffect(() => {
    function refresh() {
      if (!document.hidden) reload();
    }
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);

  useEffect(() => {
    if (!open) return;
    const trigger = open === "notifications" ? bell.current : profile.current;
    panel.current.focus({ preventScroll: true });
    function dismiss(event) {
      if (!wrap.current?.contains(event.target)) setOpen(null);
    }
    function escape(event) {
      if (event.key === "Escape") {
        setOpen(null);
        trigger.focus({ preventScroll: true });
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function close() {
    setOpen(null);
    (showingInbox ? bell : profile).current.focus({ preventScroll: true });
  }

  return (
    <div className="header-actions" ref={wrap}>
      <div className="top-role">
        <span className="online-dot" />
        {admin ? "Admin workspace" : "Student workspace"}
      </div>
      <button
        ref={bell}
        className="header-trigger bell-trigger"
        aria-label="Notifications"
        aria-description={unread + " unread"}
        aria-expanded={showingInbox}
        aria-haspopup="dialog"
        aria-controls={showingInbox ? "header-panel" : undefined}
        onClick={() => {
          if (!showingInbox) reload();
          setOpen(showingInbox ? null : "notifications");
        }}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="inbox-badge" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      <button
        ref={profile}
        className="header-trigger profile-trigger"
        aria-label="View profile"
        aria-expanded={open === "profile"}
        aria-haspopup="dialog"
        aria-controls={open === "profile" ? "header-panel" : undefined}
        onClick={() => setOpen(open === "profile" ? null : "profile")}
      >
        <UserRound size={20} />
      </button>
      {open && (
        <section
          ref={panel}
          role="dialog"
          tabIndex={-1}
          id="header-panel"
          aria-labelledby="header-panel-title"
          className={
            "header-panel " +
            (showingInbox ? "inbox-popover" : "profile-popover")
          }
        >
          <div className="header-panel-title">
            <h2 id="header-panel-title">
              {showingInbox ? "Notifications" : "My profile"}
            </h2>
            <button
              className="header-mini"
              aria-label={
                showingInbox ? "Close notifications" : "Close profile details"
              }
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
          {showingInbox ? (
            <NotificationList
              inbox={inbox}
              admin={admin}
              unread={unread}
              navigate={(next) => {
                close();
                setPage(next, { reload: true });
              }}
            />
          ) : (
            <Profile user={user} onLogout={onLogout} />
          )}
        </section>
      )}
    </div>
  );
}
