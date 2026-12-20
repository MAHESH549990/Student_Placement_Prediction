import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";
import App from "./App.jsx";
import "./style.css";
import "./app.css";
import "./career.css";
import "./workspace.css";
import "./readability.css";
import "./tools.css";
import "./polish.css";
import "./library.css";
import "./workspace-design.css";
import "./components/StudentMeters.css";
import "./profile.css";
import "./auth.css";
import "./interface-polish.css";
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
