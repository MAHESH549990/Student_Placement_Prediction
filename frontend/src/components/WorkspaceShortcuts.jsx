import React from "react";
import { ArrowUpRight } from "lucide-react";

export default function WorkspaceShortcuts({ title, items, onNavigate }) {
  return (
    <section className="workspace-shortcuts" aria-label={title}>
      <div className="shortcuts-heading">
        <div>
          <span className="eyebrow">QUICK ACCESS</span>
          <h2>{title}</h2>
        </div>
      </div>
      <div className="shortcuts-grid">
        {items.map(({ page, title: name, detail, icon: Icon, tone }) => (
          <button
            key={page}
            className="shortcut-card"
            onClick={() => onNavigate(page)}
          >
            <span className={"shortcut-icon " + (tone || "")}>
              <Icon size={21} />
            </span>
            <span className="shortcut-copy">
              <b>{name}</b>
              <small>{detail}</small>
            </span>
            <ArrowUpRight className="shortcut-arrow" size={17} />
          </button>
        ))}
      </div>
    </section>
  );
}
