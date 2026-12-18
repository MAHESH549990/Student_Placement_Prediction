import React, { useState } from "react";
import {
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  Check,
  CircleCheck,
  ClipboardList,
  RefreshCw,
} from "lucide-react";
import { Alert, post, useAction } from "./WorkspaceTools";

const categories = {
  training: ["Training assignment", ClipboardList],
  training_complete: ["Training update", CircleCheck, "Training & skill gaps"],
  application: [
    "New application",
    BriefcaseBusiness,
    "Applications & outcomes",
    "Applications",
  ],
  stage: ["Application update", BriefcaseBusiness, "My applications"],
};

const timestamp = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export default function NotificationList({ inbox, admin, unread, navigate }) {
  const [filter, setFilter] = useState("All");
  const { busy, error, run } = useAction();
  const { data, pending, reload } = inbox;
  const tasks = new Map(data?.training?.map((task) => [task.id, task]));
  const training = filter === "Training";
  const items = training
    ? [...tasks.values()].map((task) => ({
        id: task.id,
        task_id: task.id,
        type: "training",
        message: task.title,
        created_at: task.created_at,
      }))
    : data?.notifications.filter((n) => filter === "All" || !n.read_at) || [];

  function update(path) {
    run(async () => {
      await post(path, {}, "PATCH");
      reload();
    });
  }

  return (
    <>
      <div className="inbox-controls">
        {(admin ? ["All", "Unread"] : ["All", "Unread", "Training"]).map(
          (name) => (
            <button
              key={name}
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
            >
              {name}
              {name === "Unread" && unread > 0 ? " (" + unread + ")" : ""}
            </button>
          ),
        )}
        <button
          className="header-mini"
          aria-label="Refresh notifications"
          disabled={pending || busy}
          onClick={reload}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <div className="inbox-list" aria-busy={pending || busy} key={filter}>
        <Alert
          message={inbox.error || error}
          retry={inbox.error ? reload : undefined}
        />
        {!data && pending && <p role="status">Loading notifications…</p>}
        {data && items.length === 0 && (
          <div className="inbox-empty" role="status">
            <span>
              <CircleCheck size={25} />
            </span>
            <strong>
              {training
                ? "No training assigned"
                : filter === "Unread"
                  ? "No unread notifications"
                  : "You're all caught up"}
            </strong>
            {filter === "All" && (
              <p>
                {admin
                  ? "New applications and student training updates will appear here."
                  : "Training assignments and application updates will appear here."}
              </p>
            )}
          </div>
        )}
        {items.map((item) => {
          const [title, Icon, destination, link = destination] = categories[
            item.type
          ] || ["Update", Bell];
          const task = tasks.get(item.task_id);
          const isNew = !training && !item.read_at;
          return (
            <article
              key={item.id}
              className={isNew ? "inbox-item unread" : "inbox-item"}
            >
              <span className="inbox-icon">
                <Icon size={18} />
              </span>
              <div>
                <strong>
                  {title}
                  {isNew && <span aria-label="Unread" />}
                </strong>
                <time dateTime={item.created_at}>
                  {timestamp.format(new Date(item.created_at))}
                </time>
                <p>{item.message}</p>
                {task?.status === "self-reported complete" && (
                  <small>
                    <CircleCheck size={15} />
                    Completed · self-reported
                  </small>
                )}
                <div className="inbox-actions">
                  {task?.status === "assigned" && (
                    <button
                      disabled={busy || pending}
                      onClick={() => update("/training/" + task.id)}
                    >
                      Mark training complete
                    </button>
                  )}
                  {!admin && !task && item.type === "training" && (
                    <button onClick={() => setFilter("Training")}>
                      View training <ArrowUpRight size={15} />
                    </button>
                  )}
                  {destination && (
                    <button onClick={() => navigate(destination)}>
                      {link}
                      <ArrowUpRight size={15} />
                    </button>
                  )}
                  {isNew && (
                    <button
                      className="read-action"
                      disabled={busy || pending}
                      onClick={() => update("/notifications/" + item.id)}
                    >
                      <Check size={15} />
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
