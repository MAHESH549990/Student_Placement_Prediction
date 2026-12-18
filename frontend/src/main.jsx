import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./style.css";
import "./app.css";
import "./auth.css";
import "./career.css";
import "./workspace.css";
import "./readability.css";
import "./tools.css";
import "./polish.css";
import "./library.css";
import "./workspace-design.css";
import "./components/StudentMeters.css";
import "./profile.css";
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
