import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type DesktopTheme = "light" | "dark";

export const LIGHT_BACKGROUND = "#f7f7fb";
export const DARK_BACKGROUND = "#0d0e11";

export function themeFilePath(userData: string): string {
  return join(userData, "theme.json");
}

export function parseTheme(value: unknown): DesktopTheme | undefined {
  if (value === "light" || value === "dark") return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const theme = (value as { theme?: unknown }).theme;
    if (theme === "light" || theme === "dark") return theme;
  }
  return undefined;
}

export function readTheme(userData: string): DesktopTheme {
  const file = themeFilePath(userData);
  try {
    if (!existsSync(file)) return "dark";
    return parseTheme(JSON.parse(readFileSync(file, "utf8"))) ?? "dark";
  } catch {
    return "dark";
  }
}

export function writeTheme(userData: string, theme: DesktopTheme): void {
  const file = themeFilePath(userData);
  const temp = `${file}.tmp`;
  try {
    writeFileSync(temp, `${JSON.stringify({ theme }, null, 2)}\n`, "utf8");
    renameSync(temp, file);
  } catch {
    /* Theme persistence is best effort; the current session still works. */
  }
}

export function backgroundForTheme(theme: DesktopTheme): string {
  return theme === "dark" ? DARK_BACKGROUND : LIGHT_BACKGROUND;
}
