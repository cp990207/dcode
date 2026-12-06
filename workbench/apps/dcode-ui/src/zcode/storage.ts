export interface UiStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface UiStorageFailure {
  operation: "migrate" | "set" | "remove";
  key: string;
}

const failureListeners = new Set<(failure: UiStorageFailure) => void>();
let reportingFailure = false;

export function onUiStorageFailure(listener: (failure: UiStorageFailure) => void): () => void {
  failureListeners.add(listener);
  return () => failureListeners.delete(listener);
}

function reportFailure(operation: UiStorageFailure["operation"], key: string): void {
  // Diagnostics persist through the same adapter. When durable storage is
  // unavailable, re-enter reporting only once instead of recursively retrying
  // the failing synchronous IPC/file write.
  if (reportingFailure) return;
  reportingFailure = true;
  try {
    for (const listener of failureListeners) {
      try {
        listener({ operation, key });
      } catch {
        /* diagnostics must never break persistence */
      }
    }
  } finally {
    reportingFailure = false;
  }
}

function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function desktopBridge(): Window["dcodeDesktop"] | undefined {
  return typeof window === "undefined" ? undefined : window.dcodeDesktop;
}

/**
 * Desktop preferences must survive the server's random port. The main process
 * owns the durable file; localStorage remains the Web fallback and a one-time
 * migration source for an existing origin.
 */
export function hasUiStorage(): boolean {
  return Boolean(desktopBridge()?.getStorageItem) || Boolean(browserStorage());
}

export const uiStorage: UiStorage = {
  getItem(key) {
    const desktop = desktopBridge();
    if (desktop?.getStorageItem) {
      try {
        const stored = desktop.getStorageItem(key);
        if (stored !== null && stored !== undefined) return stored;
      } catch {
        /* fall back to the current origin for this session */
      }
    }
    const local = browserStorage();
    let legacy: string | null = null;
    try {
      legacy = local?.getItem(key) ?? null;
    } catch {
      legacy = null;
    }
    if (legacy !== null && desktop?.setStorageItem) {
      try {
        if (desktop.setStorageItem(key, legacy) === false) reportFailure("migrate", key);
      } catch {
        reportFailure("migrate", key);
        /* migration is best effort; the value remains usable in memory */
      }
    }
    return legacy;
  },
  setItem(key, value) {
    const desktop = desktopBridge();
    if (desktop?.setStorageItem) {
      try {
        if (desktop.setStorageItem(key, value) === false) reportFailure("set", key);
      } catch {
        reportFailure("set", key);
        /* keep the browser fallback usable if IPC is unavailable */
      }
    }
    try {
      browserStorage()?.setItem(key, value);
    } catch {
      /* private mode/quota: desktop storage may still have succeeded */
    }
  },
  removeItem(key) {
    const desktop = desktopBridge();
    if (desktop?.removeStorageItem) {
      try {
        if (desktop.removeStorageItem(key) === false) reportFailure("remove", key);
      } catch {
        reportFailure("remove", key);
        /* ignore */
      }
    }
    try {
      browserStorage()?.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};
