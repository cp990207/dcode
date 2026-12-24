import type { JSX, SVGProps } from "react";

export type IconName =
  | "plus"
  | "search"
  | "chevron-right"
  | "chevron-down"
  | "arrow-left"
  | "folder"
  | "folder-open"
  | "edit"
  | "archive"
  | "unarchive"
  | "more"
  | "settings"
  | "plug"
  | "close"
  | "check"
  | "copy"
  | "download"
  | "trash"
  | "sun"
  | "moon"
  | "panel-left"
  | "send"
  | "stop"
  | "refresh"
  | "alert"
  | "info"
  | "plan"
  | "shield"
  | "shield-check"
  | "unlock"
  | "gauge"
  | "database"
  | "workspace"
  | "agents"
  | "eye"
  | "eye-off"
  | "file"
  | "terminal"
  | "tool"
  | "code"
  | "chat"
  | "work"
  | "layers"
  | "review"
  | "bug"
  | "user"
  | "branch"
  | "command"
  | "panel-right"
  | "window-minimize"
  | "window-maximize"
  | "window-close";

const PATHS: Record<IconName, JSX.Element> = {
  plus: <path d="M8 3v10M3 8h10" />,
  search: (
    <>
      <circle cx="7" cy="7" r="4" />
      <path d="m10 10 3 3" />
    </>
  ),
  "chevron-right": <path d="m6 4 4 4-4 4" />,
  "chevron-down": <path d="m4 6 4 4 4-4" />,
  "arrow-left": <path d="M13 8H3M7 4 3 8l4 4" />,
  folder: <path d="M2.5 4.5h3.4l1.4 1.5h6.2v6.5h-11z" />,
  "folder-open": (
    <>
      <path d="M2.5 4.5h3.4l1.4 1.5h6.2v1.5" />
      <path d="M2.5 12.5 4 7.5h10l-1.5 5z" />
    </>
  ),
  edit: (
    <>
      <path d="m10.5 2.5 3 3-7 7-3.5.5.5-3.5z" />
      <path d="m9 4 3 3" />
    </>
  ),
  archive: (
    <>
      <rect x="2.5" y="3" width="11" height="3" rx="1" />
      <path d="M3.5 6v6.5h9V6M6.5 8.5h3" />
    </>
  ),
  unarchive: (
    <>
      <rect x="2.5" y="3" width="11" height="3" rx="1" />
      <path d="M3.5 6v6.5h9V6M8 12V8.5M6.5 10 8 8.5l1.5 1.5" />
    </>
  ),
  more: (
    <>
      <circle cx="3.5" cy="8" r=".9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none" />
      <circle cx="12.5" cy="8" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  settings: (
    <>
      <path d="M8 1.8 9.1 3.2l1.8-.2.7 1.7 1.6.7-.2 1.8 1.4 1.1-1.4 1.1.2 1.8-1.6.7-.7 1.7-1.8-.2L8 14.4l-1.1-1.4-1.8.2-.7-1.7-1.6-.7.2-1.8L1.6 8l1.4-1.1-.2-1.8 1.6-.7.7-1.7 1.8.2z" />
      <circle cx="8" cy="8" r="2.2" />
    </>
  ),
  plug: (
    <>
      <path d="M6 2.5v3M10 2.5v3M4.5 5.5h7v2a3.5 3.5 0 0 1-7 0z" />
      <path d="M8 11v2.5" />
    </>
  ),
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  check: <path d="m3.5 8.5 3 3 6-7" />,
  copy: (
    <>
      <rect x="5.5" y="5.5" width="7" height="8" rx="1.2" />
      <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v6A1.5 1.5 0 0 0 4 11.5h1.5" />
    </>
  ),
  download: <path d="M8 2.5v7M5.5 7 8 9.5 10.5 7M3 11.5v2h10v-2" />,
  trash: <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 9h5.6l.7-9M6.5 7v4M9.5 7v4" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="2.6" />
      <path d="M8 1.8v1.2M8 13v1.2M1.8 8h1.2M13 8h1.2M3.6 3.6l.9.9M11.5 11.5l.9.9M12.4 3.6l-.9.9M4.5 11.5l-.9.9" />
    </>
  ),
  moon: <path d="M13 9.2A5.2 5.2 0 0 1 6.8 3 5.2 5.2 0 1 0 13 9.2z" />,
  "panel-left": (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="M6 3v10" />
    </>
  ),
  send: <path d="M8 12.5v-9M4.5 7 8 3.5 11.5 7" />,
  stop: <rect x="5" y="5" width="6" height="6" rx="1" fill="currentColor" stroke="none" />,
  refresh: <path d="M13 8a5 5 0 1 1-1.6-3.7M13 3.5V7h-3.5" />,
  alert: (
    <>
      <path d="M8 2.5 14 13H2z" />
      <path d="M8 6.5v3M8 11.3v.2" />
    </>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 7.2v4M8 5v.2" />
    </>
  ),
  plan: (
    <>
      <path d="M3 4.5h10M3 8h10M3 11.5h6" />
      <circle cx="1.8" cy="4.5" r=".6" fill="currentColor" stroke="none" />
      <circle cx="1.8" cy="8" r=".6" fill="currentColor" stroke="none" />
      <circle cx="1.8" cy="11.5" r=".6" fill="currentColor" stroke="none" />
    </>
  ),
  shield: <path d="M8 2.5 13 4.4v3.3c0 2.9-2 5.1-5 5.8-3-.7-5-2.9-5-5.8V4.4z" />,
  "shield-check": (
    <>
      <path d="M8 2.5 13 4.4v3.3c0 2.9-2 5.1-5 5.8-3-.7-5-2.9-5-5.8V4.4z" />
      <path d="m5.6 8 1.6 1.6 3-3.2" />
    </>
  ),
  unlock: (
    <>
      <rect x="3.5" y="7" width="9" height="6" rx="1.2" />
      <path d="M5.5 7V5.2a2.6 2.6 0 0 1 5-.9" />
    </>
  ),
  gauge: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 8 10.8 5.4" />
      <circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  database: (
    <>
      <ellipse cx="8" cy="4" rx="5" ry="1.8" />
      <path d="M3 4v7.5c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V4M3 7.8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8" />
    </>
  ),
  workspace: (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="M2.5 6.5h11M6 6.5V13" />
    </>
  ),
  agents: (
    <>
      <rect x="3" y="5" width="10" height="7" rx="2" />
      <path d="M8 5V2.8M6.2 2.8h3.6M5.8 8.2h.2M10 8.2h.2M6.2 10.2h3.6" />
    </>
  ),
  eye: (
    <>
      <path d="M1.5 8c1.4-2.75 3.75-4.5 6.5-4.5S13.1 5.25 14.5 8c-1.4 2.75-3.75 4.5-6.5 4.5S2.9 10.75 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  "eye-off": (
    <>
      <path d="M1.5 8c1.4-2.75 3.75-4.5 6.5-4.5S13.1 5.25 14.5 8c-1.4 2.75-3.75 4.5-6.5 4.5S2.9 10.75 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
      <path d="m2.5 2.5 11 11" />
    </>
  ),
  file: (
    <>
      <path d="M3.5 2.5h6l3 3v8h-9z" />
      <path d="M9.5 2.5v3h3M5.5 8h5M5.5 10.5h5" />
    </>
  ),
  terminal: (
    <>
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="m4.5 6 2 2-2 2M8 10h3.5" />
    </>
  ),
  code: <path d="m5.5 4-4 4 4 4M10.5 4l4 4-4 4M9 2.5l-2 11" />,
  tool: <path d="M9.4 2.6a2.8 2.8 0 0 0-3.2 3.7L2.8 9.7a1.8 1.8 0 0 0 2.5 2.5l3.4-3.4a2.8 2.8 0 0 0 3.7-3.2l-1.7 1.7-2.1-2.1z" />,
  chat: <path d="M2.5 3.5h11v8h-6l-3.5 2.5v-2.5h-1.5z" />,
  work: (
    <>
      <rect x="2" y="4.5" width="12" height="8" rx="1.5" />
      <path d="M6 4.5V3h4v1.5M2 8h12" />
    </>
  ),
  layers: (
    <>
      <path d="m8 2 6 3.5L8 9 2 5.5z" />
      <path d="m2 8 6 3.5L14 8M2 10.5 8 14l6-3.5" />
    </>
  ),
  review: (
    <>
      <circle cx="4" cy="3.5" r="1.5" />
      <circle cx="4" cy="12.5" r="1.5" />
      <circle cx="12" cy="12.5" r="1.5" />
      <path d="M4 5v6M12 11V7a3 3 0 0 0-3-3H7" />
    </>
  ),
  bug: (
    <>
      <path d="M5 6h6v5a3 3 0 0 1-6 0zM8 4v2M6 4.5 4.5 3M10 4.5 11.5 3" />
      <path d="M2.5 7.5 5 8M2.5 10.5 5 10M11 8l2.5-.5M11 10l2.5.5M4 12l-1.5 1.5M12 12l1.5 1.5" />
    </>
  ),
  user: (
    <>
      <circle cx="8" cy="5" r="2.5" />
      <path d="M3.5 13.5a4.5 4.5 0 0 1 9 0" />
    </>
  ),
  branch: (
    <>
      <circle cx="4" cy="3.5" r="1.5" />
      <circle cx="4" cy="12.5" r="1.5" />
      <circle cx="12" cy="5.5" r="1.5" />
      <path d="M4 5v6M5.5 3.5h3a2.5 2.5 0 0 1 2.5 2.5v.5M10.5 7h-3a2.5 2.5 0 0 0-2.5 2.5v1" />
    </>
  ),
  command: (
    <path d="M6 6H4.5a2.5 2.5 0 1 1 2.5-2.5V6Zm4 0H9V3.5A2.5 2.5 0 1 0 11.5 6H10Zm0 4H9v2.5A2.5 2.5 0 1 0 11.5 10H10ZM6 10H4.5A2.5 2.5 0 1 0 6 12.5V10Z" />
  ),
  "panel-right": (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="M10 3v10" />
    </>
  ),
  "window-minimize": <path d="M3.5 11.5h9" />,
  "window-maximize": <rect x="3" y="3" width="10" height="10" rx="1" />,
  "window-close": <path d="m4 4 8 8M12 4l-8 8" />,
};

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 16, className, ...rest }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
