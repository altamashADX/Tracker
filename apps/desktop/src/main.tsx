import React from "react";
import { createRoot } from "react-dom/client";
import "@tracker/design-tokens/css";
import "./styles.css";
import { App } from "./App";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
