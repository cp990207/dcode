/** Normalize an untrusted @reference and reject paths that can escape the workspace. */
export function normalizeWorkspaceReference(input: string): string | undefined {
  const value = String(input ?? "").trim().replace(/\\/g, "/");
  if (!value || value.startsWith("/") || /^[A-Za-z]:\//u.test(value) || value.startsWith("//")) {
    return undefined;
  }
  const parts: string[] = [];
  for (const part of value.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return undefined;
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.length > 0 ? parts.join("/") : undefined;
}
