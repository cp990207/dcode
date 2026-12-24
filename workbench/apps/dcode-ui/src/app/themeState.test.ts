import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DARK_BACKGROUND,
  LIGHT_BACKGROUND,
  backgroundForTheme,
  parseTheme,
  readTheme,
  themeFilePath,
  writeTheme,
} from "../../../dcode-desktop/src/themeState";

const dirs: string[] = [];

function tempUserData(): string {
  const dir = mkdtempSync(join(tmpdir(), "dcode-theme-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("desktop theme state", () => {
  it("defaults to dark when the file is missing or unreadable", () => {
    expect(readTheme(tempUserData())).toBe("dark");
  });

  it("round-trips only known theme values", () => {
    const dir = tempUserData();
    writeTheme(dir, "dark");
    expect(readTheme(dir)).toBe("dark");
    expect(JSON.parse(readFileSync(themeFilePath(dir), "utf8"))).toEqual({ theme: "dark" });
    writeTheme(dir, "light");
    expect(readTheme(dir)).toBe("light");
  });

  it("ignores malformed files instead of failing startup", () => {
    const dir = tempUserData();
    writeFileSync(themeFilePath(dir), "{not json", "utf8");
    expect(readTheme(dir)).toBe("dark");
    writeFileSync(themeFilePath(dir), JSON.stringify({ theme: "purple" }), "utf8");
    expect(readTheme(dir)).toBe("dark");
  });

  it("accepts a bare string or a wrapped theme object", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme({ theme: "light" })).toBe("light");
    expect(parseTheme("system")).toBeUndefined();
    expect(parseTheme(null)).toBeUndefined();
  });

  it("maps themes to window backgrounds", () => {
    expect(backgroundForTheme("light")).toBe(LIGHT_BACKGROUND);
    expect(backgroundForTheme("dark")).toBe(DARK_BACKGROUND);
  });

  it("keeps desktop window backgrounds aligned with the UI theme tokens", () => {
    const css = readFileSync(new URL("../styles-redesign.css", import.meta.url), "utf8");
    const light = css.match(/:root\s*\{[^}]*--bg-primary:\s*(#[0-9a-f]{6})/i)?.[1];
    const dark = css.match(/:root\[data-theme="dark"\]\s*\{[^}]*--bg-primary:\s*(#[0-9a-f]{6})/i)?.[1];
    expect(light).toBe(LIGHT_BACKGROUND);
    expect(dark).toBe(DARK_BACKGROUND);
  });
});
