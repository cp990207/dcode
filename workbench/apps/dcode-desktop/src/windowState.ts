import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { screen } from "electron";

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized?: boolean;
}

const DEFAULT_STATE: WindowState = { width: 1280, height: 820 };

function intersectsDisplay(state: WindowState): boolean {
  if (state.x === undefined || state.y === undefined) return false;
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return (
      state.x! + 80 > area.x &&
      state.x! < area.x + area.width - 80 &&
      state.y! + 40 > area.y &&
      state.y! < area.y + area.height - 40
    );
  });
}

export function loadWindowState(file: string): WindowState {
  if (!existsSync(file)) return { ...DEFAULT_STATE };
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<WindowState>;
    const state: WindowState = {
      width: Number.isFinite(parsed.width) ? Math.max(900, Number(parsed.width)) : DEFAULT_STATE.width,
      height: Number.isFinite(parsed.height)
        ? Math.max(600, Number(parsed.height))
        : DEFAULT_STATE.height,
      ...(Number.isFinite(parsed.x) ? { x: Number(parsed.x) } : {}),
      ...(Number.isFinite(parsed.y) ? { y: Number(parsed.y) } : {}),
      ...(parsed.maximized === true ? { maximized: true } : {}),
    };
    return intersectsDisplay(state) ? state : { ...state, x: undefined, y: undefined };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveWindowState(file: string, state: WindowState): void {
  try {
    writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
  } catch {
    /* best effort */
  }
}
