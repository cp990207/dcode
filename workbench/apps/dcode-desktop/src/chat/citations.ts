import type { ChatSource } from "./types";

const PRIVATE_IPV4 = [
  /^0\./u,
  /^10\./u,
  /^127\./u,
  /^169\.254\./u,
  /^192\.168\./u,
  /^172\.(?:1[6-9]|2\d|3[01])\./u,
  /^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./u,
  /^192\.0\.0\./u,
  /^192\.0\.2\./u,
  /^198\.18\./u,
  /^198\.51\.100\./u,
  /^203\.0\.113\./u,
  /^(?:22[4-9]|23\d|24\d|25[0-5])\./u,
];

function isPrivateIpv6(host: string): boolean {
  const normalized = host.toLowerCase().replace(/^\[|\]$/gu, "");
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("::ffff:")) {
    const ipv4 = normalized.slice("::ffff:".length);
    return PRIVATE_IPV4.some((pattern) => pattern.test(ipv4));
  }
  return false;
}

export function validatePublicHttpUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/u, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return null;
  }
  if (PRIVATE_IPV4.some((pattern) => pattern.test(host)) || isPrivateIpv6(host)) return null;
  return url;
}

export function domainFromUrl(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./u, "");
  } catch {
    return "";
  }
}

export function normalizeUrlForDedupe(value: string): string {
  const url = validatePublicHttpUrl(value);
  if (!url) return "";
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.slice(0, -1);
  const params = [...url.searchParams.entries()].filter(([key]) => !/^utm_/iu.test(key));
  params.sort(([left], [right]) => left.localeCompare(right));
  url.search = "";
  for (const [key, paramValue] of params) url.searchParams.append(key, paramValue);
  return url.toString();
}

export function stripHtml(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/\s+/gu, " ")
    .trim();
}

export function clipText(value: string, maxLength: number): string {
  const text = String(value ?? "").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export interface SourceCandidate {
  url: string;
  title: string;
  snippet: string;
  publishedAt?: string;
}

export function normalizeSources(candidates: readonly SourceCandidate[], retrievedAt: string): ChatSource[] {
  const seen = new Set<string>();
  const sources: ChatSource[] = [];
  for (const candidate of candidates) {
    const url = validatePublicHttpUrl(candidate.url);
    if (!url) continue;
    url.hash = "";
    const normalized = normalizeUrlForDedupe(url.toString());
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    sources.push({
      id: `S${sources.length + 1}`,
      url: url.toString(),
      title: clipText(stripHtml(candidate.title) || domainFromUrl(url.toString()), 160),
      domain: domainFromUrl(url.toString()),
      snippet: clipText(stripHtml(candidate.snippet), 800),
      ...(candidate.publishedAt ? { publishedAt: candidate.publishedAt } : {}),
      retrievedAt,
    });
  }
  return sources;
}

export function extractCitedIds(markdown: string, validIds: ReadonlySet<string>): string[] {
  const cited: string[] = [];
  const seen = new Set<string>();
  for (const match of markdown.matchAll(/\[\[(S\d+)\]\]/gu)) {
    const id = match[1];
    if (!validIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    cited.push(id);
  }
  return cited;
}

export function citationNumbers(markdown: string, sources: readonly ChatSource[]): Map<string, number> {
  const valid = new Set(sources.map((source) => source.id));
  return new Map(extractCitedIds(markdown, valid).map((id, index) => [id, index + 1]));
}

export function formatAnswerForCopy(markdown: string, sources: readonly ChatSource[]): string {
  const numbers = citationNumbers(markdown, sources);
  const byId = new Map(sources.map((source) => [source.id, source]));
  const body = markdown.replace(/\[\[(S\d+)\]\]/gu, (raw, id: string) => {
    const number = numbers.get(id);
    return number ? `[${number}]` : raw;
  });
  const references = [...numbers.entries()].map(([id, number]) => {
    const source = byId.get(id);
    return source ? `[${number}] ${source.title} — ${source.url}` : "";
  });
  return references.length > 0 ? `${body.trimEnd()}\n\n${references.join("\n")}` : body;
}

/** Hide a trailing partial [[S marker until the next stream frame completes it. */
export function splitPartialCitation(source: string): { ready: string; pending: string } {
  const start = source.lastIndexOf("[[");
  if (start < 0) return { ready: source, pending: "" };
  const end = source.indexOf("]]", start + 2);
  if (end >= 0) return { ready: source, pending: "" };
  return { ready: source.slice(0, start), pending: source.slice(start) };
}
