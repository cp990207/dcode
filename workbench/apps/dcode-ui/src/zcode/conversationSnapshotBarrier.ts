export const DEFAULT_SNAPSHOT_WAIT_TIMEOUT_MS = 15_000;

export interface SnapshotWait {
  readonly sessionId: string;
  readonly topic: string;
  readonly promise: Promise<void>;
  subscriptionId?: string;
  stagedSnapshot?: { subscriptionId: string; snapshot: any };
  settled: boolean;
  resolve: () => void;
  reject: (reason?: unknown) => void;
  timer?: ReturnType<typeof setTimeout>;
}

export type SnapshotAcceptResult =
  | { kind: "staged" }
  | { kind: "ready"; wait: SnapshotWait; snapshot: any }
  | { kind: "ignored" };

/**
 * 订阅 ACK 与 initial snapshot 是两个协议阶段：ACK 先返回，snapshot 后到。
 * 本屏障只负责等待当前 topic/subscription 的首个 snapshot，并拒绝旧订阅帧；
 * 投影如何应用由调用方决定。
 */
export class ConversationSnapshotBarrier {
  private wait?: SnapshotWait;

  constructor(private readonly timeoutMs = DEFAULT_SNAPSHOT_WAIT_TIMEOUT_MS) {}

  get current(): SnapshotWait | undefined {
    return this.wait;
  }

  begin(sessionId: string): SnapshotWait {
    if (this.wait) this.cancelAll(new Error("会话快照屏障已替换"));
    let resolve!: () => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    // teardown 可能先于调用方挂上 await；保留可 await 的 rejection，同时避免瞬时 unhandled rejection。
    void promise.catch(() => undefined);
    const wait: SnapshotWait = {
      sessionId,
      topic: `conversation/${sessionId}`,
      promise,
      resolve,
      reject,
      settled: false,
    };
    wait.timer = setTimeout(() => {
      this.cancel(wait, new Error("会话快照等待超时，请重试"));
    }, this.timeoutMs);
    this.wait = wait;
    return wait;
  }

  bind(wait: SnapshotWait, subscriptionId: string): { snapshot?: any } {
    if (wait.settled || this.wait !== wait) throw new Error("快照屏障已失效");
    wait.subscriptionId = subscriptionId;
    const staged = wait.stagedSnapshot;
    wait.stagedSnapshot = undefined;
    if (!staged || staged.subscriptionId !== subscriptionId) return {};
    return { snapshot: staged.snapshot };
  }

  accept(topic: unknown, subscriptionId: unknown, snapshot: any): SnapshotAcceptResult {
    const wait = this.wait;
    if (!wait || topic !== wait.topic || typeof subscriptionId !== "string") {
      return { kind: "ignored" };
    }
    if (!wait.subscriptionId) {
      wait.stagedSnapshot = { subscriptionId, snapshot };
      return { kind: "staged" };
    }
    if (subscriptionId !== wait.subscriptionId) return { kind: "ignored" };
    return { kind: "ready", wait, snapshot };
  }

  resolve(wait: SnapshotWait): void {
    this.settle(wait);
    wait.resolve();
  }

  cancel(wait: SnapshotWait, error: unknown): void {
    if (wait.settled) return;
    this.settle(wait);
    wait.reject(error);
  }

  cancelAll(error: unknown): void {
    if (this.wait) this.cancel(this.wait, error);
  }

  private settle(wait: SnapshotWait): void {
    if (wait.settled) return;
    wait.settled = true;
    if (wait.timer) clearTimeout(wait.timer);
    if (this.wait === wait) this.wait = undefined;
  }
}
