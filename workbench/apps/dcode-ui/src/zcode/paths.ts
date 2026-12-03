/** Pure path helpers for the workspace directory picker.
 *
 * Browser code cannot import node:path, so this module keeps the small subset
 * of Windows/POSIX path behavior the picker needs. Display paths always use
 * forward slashes; comparisons are case-insensitive on Windows.
 */

export interface PathCrumb {
  label: string;
  path: string;
}

const DRIVE_RE = /^([a-zA-Z]:)[\\/]*(.*)$/;
const UNC_RE = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)(.*)$/;
const POSIX_RE = /^\/(.*)$/;

export function isWindowsPath(path: string): boolean {
  const value = path.trim();
  return DRIVE_RE.test(value) || /^[\\/]{2}[^\\/]/.test(value);
}

export function isAbsolutePath(path: string): boolean {
  const value = path.trim();
  return DRIVE_RE.test(value) || POSIX_RE.test(value) || /^[\\/]{2}[^\\/]/.test(value);
}

/** Normalize separators and dot segments while preserving the path kind. */
export function normalizePath(input: string): string {
  const source = input.trim();
  if (!source) return "";

  const drive = source.match(DRIVE_RE);
  if (drive) {
    const rest = normalizeSegments(drive[2]);
    const root = `${drive[1]}/`;
    return rest.length ? `${root}${rest.join("/")}` : root;
  }

  const unc = source.match(UNC_RE);
  if (unc) {
    const rest = normalizeSegments(unc[3]);
    const root = `//${unc[1]}/${unc[2]}`;
    return rest.length ? `${root}/${rest.join("/")}` : root;
  }

  const posix = source.match(POSIX_RE);
  if (posix) {
    const rest = normalizeSegments(posix[1]);
    return rest.length ? `/${rest.join("/")}` : "/";
  }

  return normalizeSegments(source).join("/");
}

function normalizeSegments(input: string): string[] {
  const segments: string[] = [];
  for (const segment of input.replace(/\\/g, "/").split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments;
}

export function parentDirectory(input: string): string | undefined {
  const path = normalizePath(input);
  if (!path) return undefined;

  const drive = path.match(/^([a-zA-Z]:)\/(.*)$/);
  if (drive) {
    const segments = splitSegments(drive[2]);
    if (!segments.length) return undefined;
    segments.pop();
    return segments.length ? `${drive[1]}/${segments.join("/")}` : `${drive[1]}/`;
  }

  const unc = path.match(/^\/\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
  if (unc) {
    const segments = splitSegments(unc[3] ?? "");
    if (!segments.length) return undefined;
    segments.pop();
    return segments.length ? `//${unc[1]}/${unc[2]}/${segments.join("/")}` : `//${unc[1]}/${unc[2]}`;
  }

  if (path === "/") return undefined;
  const segments = splitSegments(path.slice(1));
  segments.pop();
  return segments.length ? `/${segments.join("/")}` : "/";
}

export function directoryName(input: string): string {
  const path = normalizePath(input);
  if (!path) return "";
  const drive = path.match(/^([a-zA-Z]:)\/$/);
  if (drive) return drive[1];
  const unc = path.match(/^\/\/([^/]+)\/([^/]+)$/);
  if (unc) return unc[2];
  if (path === "/") return "/";
  return splitSegments(path).at(-1) ?? path;
}

export function joinPath(parent: string, child: string): string {
  const base = normalizePath(parent);
  const name = child.trim().replace(/^[\\/]+|[\\/]+$/g, "");
  if (!base) return normalizePath(name);
  if (!name) return base;
  if (base.endsWith("/")) return `${base}${name}`;
  return `${base}/${name}`;
}

export function breadcrumbs(input: string, home?: string): PathCrumb[] {
  const path = normalizePath(input);
  if (!path) return [];

  const homePath = home ? normalizePath(home) : "";
  if (homePath && samePathOrInside(path, homePath)) {
    const tail = relativeSegments(path, homePath);
    return [
      { label: "主目录", path: homePath },
      ...crumbsFromSegments(tail, homePath),
    ];
  }

  const drive = path.match(/^([a-zA-Z]:)\/(.*)$/);
  if (drive) {
    const root = `${drive[1]}/`;
    return [
      { label: drive[1], path: root },
      ...crumbsFromSegments(splitSegments(drive[2]), root),
    ];
  }

  const unc = path.match(/^\/\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
  if (unc) {
    const root = `//${unc[1]}/${unc[2]}`;
    return [
      { label: root, path: root },
      ...crumbsFromSegments(splitSegments(unc[3] ?? ""), root),
    ];
  }

  return [
    { label: "/", path: "/" },
    ...crumbsFromSegments(splitSegments(path.slice(1)), "/"),
  ];
}

export function shortenHomePath(input: string, home?: string): string {
  const path = normalizePath(input);
  const homePath = home ? normalizePath(home) : "";
  if (!path || !homePath || !samePathOrInside(path, homePath)) return path || input;
  if (samePath(path, homePath)) return "~";
  const tail = relativeSegments(path, homePath);
  return `~/${tail.join("/")}`;
}

export function samePath(left: string, right: string): boolean {
  return comparable(normalizePath(left)) === comparable(normalizePath(right));
}

export function samePathOrInside(path: string, parent: string): boolean {
  const value = comparable(normalizePath(path));
  const root = comparable(normalizePath(parent));
  if (!value || !root) return false;
  if (value === root) return true;
  return value.startsWith(root.endsWith("/") ? root : `${root}/`);
}

function comparable(path: string): string {
  return isWindowsPath(path) ? path.toLowerCase() : path;
}

function splitSegments(path: string): string[] {
  return path.split("/").filter(Boolean);
}

function crumbsFromSegments(segments: string[], root: string): PathCrumb[] {
  let current = root;
  return segments.map((segment) => {
    current = joinPath(current, segment);
    return { label: segment, path: current };
  });
}

function relativeSegments(path: string, root: string): string[] {
  if (samePath(path, root)) return [];
  const normalizedPath = normalizePath(path);
  const normalizedRoot = normalizePath(root);
  const comparableRoot = comparable(normalizedRoot);
  const comparablePath = comparable(normalizedPath);
  const remainder = comparablePath.slice(comparableRoot.length).replace(/^\/+/, "");
  const actual = normalizedPath.slice(normalizedPath.length - remainder.length);
  return splitSegments(actual);
}
