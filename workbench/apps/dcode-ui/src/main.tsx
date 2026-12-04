import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import "./styles.css";
import "./styles-picker.css";
import "./styles-menus.css";
import "./styles-status.css";
import "./styles-composer-menu.css";
import "./styles-provider-presets.css";

const container = document.getElementById("root");
if (!container) throw new Error("root element missing");

try {
  const saved = localStorage.getItem("dcode-theme");
  document.documentElement.dataset.theme = saved === "dark" ? "dark" : "light";
} catch {
  document.documentElement.dataset.theme = "light";
}

createRoot(container).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
