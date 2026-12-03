export interface ReconnectPolicy {
  baseMs: number;
  maxMs: number;
  maxAttempts: number;
  jitterRatio: number;
}

export const DEFAULT_RECONNECT_POLICY: ReconnectPolicy = {
  baseMs: 500,
  maxMs: 8000,
  maxAttempts: 8,
  jitterRatio: 0.2,
};

export interface ReconnectState {
  attempt: number;
  maxAttempts: number;
  delayMs?: number;
}

export function nextReconnectDelay(
  attempt: number,
  policy: ReconnectPolicy = DEFAULT_RECONNECT_POLICY,
  random: () => number = Math.random,
): number {
  const safeAttempt = Number.isFinite(attempt) ? Math.max(1, Math.floor(attempt)) : 1;
  const raw = Math.min(policy.maxMs, policy.baseMs * 2 ** (safeAttempt - 1));
  const jitter = raw * policy.jitterRatio * (random() * 2 - 1);
  return Math.max(0, Math.round(raw + jitter));
}

export function reconnectLabel(state?: ReconnectState): string {
  if (!state) return "重连中";
  const attempt = Math.min(Math.max(0, state.attempt), state.maxAttempts);
  return `重连中 ${attempt}/${state.maxAttempts}`;
}
