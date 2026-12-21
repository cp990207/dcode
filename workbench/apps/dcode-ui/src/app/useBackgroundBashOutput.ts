import { useCallback, useEffect, useState } from "react";
import type {
  BackgroundBashOutput,
  BackgroundBashOutputResult,
} from "@zcode/shared/zcode-protocol-v4";

export type ReadBackgroundBashOutput = (
  workId: string,
) => Promise<BackgroundBashOutputResult>;

/** Poll a bounded output snapshot only while its task row is expanded. */
export function useBackgroundBashOutput(
  workId: string,
  active: boolean,
  read: ReadBackgroundBashOutput,
) {
  const [latest, setLatest] = useState<BackgroundBashOutput | null>(null);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    setLatest(null);
    setError(undefined);
  }, [workId]);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let timer = 0;
    const poll = async () => {
      try {
        const result = await read(workId);
        if (disposed) return;
        if (result.kind !== "output") {
          setError(
            result.kind === "unsupported"
              ? "当前运行时不支持后台输出查询"
              : result.kind === "unavailable"
                ? "后台输出当前不可用"
                : "读取后台输出失败",
          );
          return;
        }
        setLatest(result);
        setError(undefined);
        if (result.status === "running") {
          timer = window.setTimeout(() => void poll(), 1000);
        }
      } catch (cause) {
        if (!disposed) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    };
    void poll();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [active, read, retry, revision, workId]);

  return { latest, error, retry };
}
