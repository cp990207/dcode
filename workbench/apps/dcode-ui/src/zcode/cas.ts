/**
 * CAS convergence helpers for V4 conversation commands.
 *
 * ZCode's host retries a stale config command with `revisionAtDecision` from
 * the ACK. The browser client already holds the projection, but its revision
 * can race a concurrent turn update; the same one-step convergence keeps mode
 * switches from failing on a harmless stale watermark.
 */
export interface CasWatermark {
  baseRevision: number;
  baseLogEpoch: string;
}

export function isStaleAck(ack: any): boolean {
  return ack?.status === "stale";
}

export function staleWatermark(
  ack: any,
  current: CasWatermark,
): CasWatermark | undefined {
  const revision = Number(ack?.revisionAtDecision);
  if (!Number.isFinite(revision) || revision <= current.baseRevision) {
    return undefined;
  }
  return { baseRevision: revision, baseLogEpoch: current.baseLogEpoch };
}
