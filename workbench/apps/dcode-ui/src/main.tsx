import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { uiStorage } from "./zcode/storage";
import "./styles.css";
import "./styles-picker.css";
import "./styles-menus.css";
import "./styles-status.css";
import "./styles-composer-menu.css";
import "./styles-provider-presets.css";
import "./styles-provider-config.css";
import "./styles-tools.css";
import "./styles-reasoning.css";
import "./app/styles-session-insights.css";
import "./app/styles-session-timeline.css";
import "./styles-modern.css";
import "./styles-redesign.css";
import "./styles-chat.css";

const container = document.getElementById("root");
if (!container) throw new Error("root element missing");

function initialTheme(): "light" | "dark" {
  const desktop = window.dcodeDesktop?.initialTheme;
  if (desktop === "light" || desktop === "dark") return desktop;
  try {
    return uiStorage.getItem("dcode-theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

const theme = initialTheme();
document.documentElement.dataset.theme = theme;
try {
  // The desktop server uses an ephemeral port, so its origin-scoped
  // localStorage is not stable across launches. Seed it from the main process
  // value to keep React's initial state in agreement.
  uiStorage.setItem("dcode-theme", theme);
} catch {
  /* localStorage may be unavailable; data-theme is already applied. */
}
window.dcodeDesktop?.setThemeSource?.(theme);

createRoot(container).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
