import { describe, expect, it } from "vitest";
import { canSubmitComposer, selectedModelEnabled, type ComposerAvailabilityInput } from "./composerAvailability";

const providers = [
  {
    providerId: "mock",
    models: [
      { modelId: "mock-model", config: { enabled: true } },
      { modelId: "disabled-model", config: { enabled: false } },
    ],
  },
];

const ready: ComposerAvailabilityInput = {
  draft: "hello",
  connected: true,
  sessionSnapshotReady: true,
  sending: false,
  running: false,
  providers,
  config: { modelSelection: { providerId: "mock", modelId: "mock-model" } },
};

describe("composer availability", () => {
  it("allows only a connected, ready, idle session with an enabled selected model", () => {
    expect(canSubmitComposer(ready)).toBe(true);
  });

  it.each([
    ["blank", { draft: "   " }],
    ["disconnected", { connected: false }],
    ["snapshot pending", { sessionSnapshotReady: false }],
    ["sending", { sending: true }],
    ["running", { running: true }],
    ["no providers", { providers: [] }],
    ["missing provider", { config: { modelSelection: { providerId: "missing", modelId: "mock-model" } } }],
    ["missing model", { config: { modelSelection: { providerId: "mock", modelId: "missing" } } }],
    ["disabled model", { config: { modelSelection: { providerId: "mock", modelId: "disabled-model" } } }],
  ])("rejects %s", (_label, patch) => {
    expect(canSubmitComposer({ ...ready, ...patch })).toBe(false);
  });

  it("supports legacy config fields and a single-provider fallback", () => {
    expect(selectedModelEnabled(providers, { provider: "mock", model: "mock-model" })).toBe(true);
    expect(selectedModelEnabled(providers, {}, "mock-model")).toBe(true);
    expect(selectedModelEnabled(providers, {}, undefined)).toBe(false);
  });
});
