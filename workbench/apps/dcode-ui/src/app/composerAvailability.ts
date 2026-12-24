export interface ComposerModel {
  modelId: string;
  config?: { enabled?: boolean };
}

export interface ComposerProvider {
  providerId: string;
  enabled?: boolean;
  config?: { enabled?: boolean };
  models?: ComposerModel[];
}

export interface ComposerAvailabilityInput {
  draft: string;
  connected: boolean;
  sessionSnapshotReady: boolean;
  sending: boolean;
  running: boolean;
  providers: ComposerProvider[];
  config: Record<string, any>;
  fallbackModel?: string;
}

export function selectedModelEnabled(
  providers: ComposerProvider[],
  config: Record<string, any>,
  fallbackModel?: string,
): boolean {
  const providerId = String(config?.modelSelection?.providerId ?? config?.provider ?? "");
  const modelId = String(config?.modelSelection?.modelId ?? config?.model ?? fallbackModel ?? "");
  if (!modelId) return false;
  const provider = providerId
    ? providers.find((item) => item.providerId === providerId)
    : providers.length === 1
      ? providers[0]
      : undefined;
  if (!provider || provider.enabled === false || provider.config?.enabled === false) return false;
  return Boolean(provider.models?.some((model) => model.modelId === modelId && model.config?.enabled !== false));
}

export function canSubmitComposer(input: ComposerAvailabilityInput): boolean {
  return Boolean(
    input.draft.trim() &&
    input.connected &&
    input.sessionSnapshotReady &&
    !input.sending &&
    !input.running &&
    selectedModelEnabled(input.providers, input.config, input.fallbackModel),
  );
}
