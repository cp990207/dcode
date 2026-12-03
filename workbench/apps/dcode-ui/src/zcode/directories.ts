/** Directory listing helpers shared by the workspace picker and connection. */

export interface DirectoryEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  isSymbolicLink?: boolean;
}

export interface DirectoryListing {
  path: string;
  entries: DirectoryEntry[];
  totalDirectories: number;
  truncated: boolean;
}

export const DIRECTORY_LIMIT = 500;

/** Keep directories only, preserving the server's directory-first ordering. */
export function directoriesOnly(
  entries: readonly DirectoryEntry[],
  limit = DIRECTORY_LIMIT,
): DirectoryEntry[] {
  return entries.filter((entry) => entry.type === "directory").slice(0, limit);
}

/** Build a display-capped listing while keeping the pre-cap directory count. */
export function directoryListing(
  path: string,
  entries: readonly DirectoryEntry[],
  limit = DIRECTORY_LIMIT,
): DirectoryListing {
  const directories = entries.filter((entry) => entry.type === "directory");
  return {
    path,
    entries: directories.slice(0, limit),
    totalDirectories: directories.length,
    truncated: directories.length > limit,
  };
}

/** Prefer the Host's business message and map common filesystem failures. */
export function directoryError(error: unknown): string {
  const raw = rawMessage(error);
  if (/project\.absolute-path-required/i.test(raw)) {
    return "请输入 Server 主机上的绝对路径，例如 D:/projects/demo";
  }
  if (/ENOENT|no such file|not found/i.test(raw)) return "目录不存在或已被移动";
  if (/ENOTDIR|not a directory/i.test(raw)) return "该路径不是目录";
  if (/EACCES|EPERM|permission denied|access denied/i.test(raw)) {
    return "没有权限访问该目录";
  }
  if (/ENAMETOOLONG|name too long/i.test(raw)) return "路径过长，请缩短后重试";
  if (/not ready|connection|closed|未就绪/i.test(raw)) {
    return "连接未就绪，可改用手动输入";
  }
  return raw;
}

function rawMessage(error: unknown): string {
  if (error && typeof error === "object" && "rpcError" in error) {
    const rpcError = (error as { rpcError?: unknown }).rpcError;
    if (rpcError && typeof rpcError === "object" && "message" in rpcError) {
      const message = (rpcError as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) return message;
    }
  }
  if (error instanceof Error && error.message.trim()) return error.message;
  return String(error);
}
