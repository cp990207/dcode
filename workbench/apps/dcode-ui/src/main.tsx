import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import "./styles.css";
import "./styles-picker.css";
import "./styles-menus.css";
import "./styles-status.css";
import "./styles-composer-menu.css";
import "./styles-provider-presets.css";
import "./styles-provider-config.css";

const container = document.getElementById("root");
if (!container) throw new Error("root element missing");

function initialTheme(): "light" | "dark" {
  const desktop = window.dcodeDesktop?.initialTheme;
  if (desktop === "light" || desktop === "dark") return desktop;
  try {
    return localStorage.getItem("dcode-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

const theme = initialTheme();
document.documentElement.dataset.theme = theme;
try {
  // The desktop server uses an ephemeral port, so its origin-scoped
  // localStorage is not stable across launches. Seed it from the main process
  // value to keep React's initial state in agreement.
  localStorage.setItem("dcode-theme", theme);
} catch {
  /* localStorage may be unavailable; data-theme is already applied. */
}
window.dcodeDesktop?.setThemeSource?.(theme);

createRoot(container).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
