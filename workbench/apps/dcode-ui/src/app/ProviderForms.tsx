import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import {
  CUSTOM_PROTOCOLS,
  THINKING_PRESETS,
  buildCustomProviderConfig,
  buildModelConfig,
  defaultThinkingPreset,
  emptyModelDraft,
  protocolOption,
  thinkingPresetMap,
  validateCustomProvider,
  type CustomModelDraft,
  type CustomProviderDraft,
  type ThinkingPresetId,
} from "../zcode/customProvider";
import { buildNewProviderConfig, buildProviderOverlay, providerKeyConfigured, providerTemplateLabel } from "../zcode/providers";
import { remainingProviderTemplates, resolveProviderPresets } from "../zcode/providerPresets";
import { levelsForPreset, modelContextSummary, modelThinkingSummary, modelToDraft } from "./providerDraft";

export interface ProviderCreateInput {
  templateId?: string;
  providerName?: string;
  initialConfig: Record<string, any>;
}

export interface CustomProviderCreateInput {
  providerName?: string;
  initialConfig: Record<string, any>;
  models: Array<{ modelId: string; config: Record<string, any> }>;
}

export interface ProviderFormCallbacks {
  onCreate: (input: ProviderCreateInput) => Promise<void>;
  onCreateCustom: (
    input: CustomProviderCreateInput,
  ) => Promise<{ modelErrors: Array<{ modelId: string; error: string }> }>;
  onSave: (
    providerId: string,
    config: Record<string, any>,
    metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
  ) => Promise<void>;
  onAddModel: (providerId: string, modelId: string, config: Record<string, any>) => Promise<void>;
  onSaveModel: (input: {
    providerId: string;
    originalModelId: string;
    nextModelId: string;
    config: Record<string, any>;
    basedOnRevision: number;
  }) => Promise<void>;
  onDeleteModel: (providerId: string, modelId: string) => Promise<void>;
  onSetModelEnabled: (providerId: string, modelId: string, enabled: boolean) => Promise<void>;
  onDeleteProvider: (providerId: string) => Promise<void>;
  onTestModel: (providerId: string, modelId: string) => Promise<{ success: boolean; message?: string }>;
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

export function ProviderCreateForm({
  templates,
  loading,
  onClose,
  ...callbacks
}: {
  templates: readonly any[];
  loading: boolean;
  onClose: () => void;
} & Pick<ProviderFormCallbacks, "onCreate" | "onCreateCustom">) {
  const [mode, setMode] = useState<"template" | "custom">(() =>
    templates.length === 0 ? "custom" : "template",
  );
  return (
    <div className="settings-card provider-create">
      <div className="settings-card-head">
        <div>
          <h3>添加 Provider</h3>
          <p>
            常用模板适合已支持的厂商；自定义 Provider 可接任意 OpenAI / Anthropic 兼容端点。
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="关闭添加表单" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>

      <div className="provider-create-mode" role="tablist" aria-label="添加方式">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "template"}
          className={mode === "template" ? "provider-mode active" : "provider-mode"}
          onClick={() => setMode("template")}
        >
          常用模板
          <span>{templates.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "custom"}
          className={mode === "custom" ? "provider-mode active" : "provider-mode"}
          onClick={() => setMode("custom")}
        >
          自定义 Provider
        </button>
      </div>

      {mode === "template" ? (
        <TemplateProviderForm
          templates={templates}
          loading={loading}
          onClose={onClose}
          onCreate={callbacks.onCreate}
        />
      ) : (
        <>
          {!loading && templates.length === 0 ? (
            <p className="provider-form-hint">未加载到内置模板；可以直接填写自定义端点。</p>
          ) : null}
          <CustomProviderForm onClose={onClose} onCreateCustom={callbacks.onCreateCustom} />
        </>
      )}
    </div>
  );
}

function TemplateProviderForm({
  templates,
  loading,
  onClose,
  onCreate,
}: {
  templates: readonly any[];
  loading: boolean;
  onClose: () => void;
  onCreate: ProviderFormCallbacks["onCreate"];
}) {
  const [templateId, setTemplateId] = useState("");
  const [providerName, setProviderName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const { groups, recommendedIds } = useMemo(
    () => resolveProviderPresets(templates),
    [templates],
  );
  const remaining = useMemo(
    () => remainingProviderTemplates(templates, recommendedIds),
    [recommendedIds, templates],
  );
  const selectedPreset = groups
    .flatMap((group) => group.presets)
    .find((preset) => preset.templateId === templateId);

  useEffect(() => {
    if (templateId || templates.length === 0) return;
    const preferred = groups[0]?.presets[0]?.templateId ?? templates[0].templateId;
    setTemplateId(preferred);
  }, [groups, templateId, templates]);

  const template = templates.find((item: any) => item.templateId === templateId);
  const selectTemplate = (nextId: string) => {
    setTemplateId(nextId);
    setBaseUrl("");
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const initialConfig = buildNewProviderConfig(template, { apiKey, baseUrl });
      await onCreate({
        templateId,
        ...(providerName.trim() ? { providerName: providerName.trim() } : {}),
        initialConfig,
      });
      setApiKey("");
      setBaseUrl("");
      setProviderName("");
      setNotice("已创建 Provider；模型下拉会自动刷新。");
      onClose();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="provider-form" onSubmit={(event) => void submit(event)}>
      {loading && templates.length === 0 ? (
        <p className="provider-form-hint">正在加载内置模板…</p>
      ) : null}
      {!loading && templates.length === 0 ? (
        <p className="provider-form-hint">
          未加载到内置模板；可以直接切到“自定义 Provider”填写端点。
        </p>
      ) : null}
      {groups.length > 0 ? (
        <div className="provider-preset-groups" aria-label="常用模板">
          {groups.map((group) => (
            <section key={group.vendor} className="provider-preset-group">
              <h4>{group.vendor}</h4>
              <div className="provider-preset-grid">
                {group.presets.map((preset) => (
                  <button
                    key={preset.templateId}
                    type="button"
                    className={
                      preset.templateId === templateId
                        ? "provider-preset-card active"
                        : "provider-preset-card"
                    }
                    aria-pressed={preset.templateId === templateId}
                    onClick={() => selectTemplate(preset.templateId)}
                  >
                    <span className={`provider-preset-badge ${preset.flavor}`}>
                      {preset.badge}
                    </span>
                    <span className="provider-preset-title">{preset.title}</span>
                    <span className="provider-preset-meta">
                      {preset.protocolLabel} · {preset.modelCount} 个模型
                    </span>
                    <span className="provider-preset-desc">{preset.description}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}
      {selectedPreset ? (
        <div className="provider-preset-selected">
          <span className={`provider-preset-badge ${selectedPreset.flavor}`}>
            {selectedPreset.badge}
          </span>
          <strong>{selectedPreset.title}</strong>
          <code>{selectedPreset.baseUrl || "自定义端点"}</code>
        </div>
      ) : null}
      <details className="provider-all-templates" open={groups.length === 0}>
        <summary>全部模板（{templates.length}）</summary>
        <label>
          <span>模板</span>
          <select
            value={templateId}
            onChange={(event) => selectTemplate(event.target.value)}
            disabled={templates.length === 0}
          >
            {templates.map((item: any) => (
              <option key={item.templateId} value={item.templateId}>
                {providerTemplateLabel(item)} ({item.templateId})
              </option>
            ))}
          </select>
        </label>
      </details>
      <div className="provider-create-grid">
        <label>
          <span>名称（可选）</span>
          <input
            type="text"
            value={providerName}
            onChange={(event) => setProviderName(event.target.value)}
          />
        </label>
        <label>
          <span>API Key</span>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label>
          <span>Base URL（可选）</span>
          <input
            type="text"
            value={baseUrl}
            placeholder={template?.config?.api?.baseUrl ?? "覆盖模板 Base URL"}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
      </div>
      {error ? <div className="provider-form-error">{error}</div> : null}
      {notice ? <div className="provider-form-notice">{notice}</div> : null}
      <div className="settings-card-actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button
          type="submit"
          className="button primary"
          disabled={busy || !templateId || !apiKey.trim()}
        >
          {busy ? "创建中…" : "添加 Provider"}
        </button>
      </div>
      {remaining.length > 0 ? (
        <p className="provider-form-hint">
          还有 {remaining.length} 个模板可在上方“全部模板”中选择。
        </p>
      ) : null}
    </form>
  );
}

function CustomProviderForm({
  onClose,
  onCreateCustom,
}: {
  onClose: () => void;
  onCreateCustom: ProviderFormCallbacks["onCreateCustom"];
}) {
  const [name, setName] = useState("");
  const [protocol, setProtocol] = useState<string>("openai-chat-completions");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [models, setModels] = useState<CustomModelDraft[]>([
    { ...emptyModelDraft(), thinkingPreset: defaultThinkingPreset("openai-chat-completions") },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [modelErrors, setModelErrors] = useState<Array<{ modelId: string; error: string }>>([]);

  const patchModel = (index: number, patch: Partial<CustomModelDraft>) => {
    setModels((current) =>
      current.map((model, position) => (position === index ? { ...model, ...patch } : model)),
    );
  };
  const changeProtocol = (next: string) => {
    const oldDefault = defaultThinkingPreset(protocol);
    const nextDefault = defaultThinkingPreset(next);
    setProtocol(next);
    setModels((current) =>
      current.map((model) =>
        model.thinkingPreset === oldDefault ? { ...model, thinkingPreset: nextDefault } : model,
      ),
    );
  };
  const changePreset = (index: number, preset: ThinkingPresetId) => {
    const current = models[index];
    patchModel(index, {
      thinkingPreset: preset,
      thinkingLevels: levelsForPreset(current.thinkingLevels, preset),
      ...(preset === "custom" && !current.thinkingMap
        ? { thinkingMap: thinkingPresetMap(defaultThinkingPreset(protocol)) }
        : {}),
    });
  };

  const draft: CustomProviderDraft = {
    name,
    protocol,
    baseUrl,
    apiKey,
    models,
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    setModelErrors([]);
    const validation = validateCustomProvider(draft);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    try {
      const initialConfig = buildCustomProviderConfig(draft);
      const payload = models.map((model) => ({
        modelId: model.id.trim(),
        config: buildModelConfig(model, protocol),
      }));
      const result = await onCreateCustom({
        providerName: name.trim() || "自定义 Provider",
        initialConfig,
        models: payload,
      });
      if (result.modelErrors.length > 0) {
        setModelErrors(result.modelErrors);
        setError("Provider 已创建，但部分模型添加失败；修正后可继续在列表中编辑。");
        return;
      }
      onClose();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="provider-form" onSubmit={(event) => void submit(event)}>
      <p className="provider-form-hint">
        适用于中转站、自建网关与本地模型。模型会继承核心的上下文/工具默认值。
        核心目前要求非空 API Key；留空仅能保存草稿，Provider 不可用于对话，可稍后补填。
      </p>
      <div className="provider-create-grid">
        <label>
          <span>名称（可选）</span>
          <input
            type="text"
            value={name}
            placeholder="例如：公司中转 / 本地 Ollama"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          <span>API 协议</span>
          <select value={protocol} onChange={(event) => changeProtocol(event.target.value)}>
            {CUSTOM_PROTOCOLS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Base URL</span>
          <input
            type="text"
            value={baseUrl}
            placeholder={protocolOption(protocol).baseUrlPlaceholder}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
        <label>
          <span>API Key（可留空暂存）</span>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            placeholder="sk-..."
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
      </div>

      <div className="provider-model-list">
        <div className="provider-model-list-head">
          <strong>模型</strong>
          <span>{models.length} 个</span>
        </div>
        {models.map((model, index) => (
          <div className="provider-model-draft" key={index}>
            <ModelDraftFields
              value={model}
              protocol={protocol}
              onChange={(patch) => patchModel(index, patch)}
            />
            <button
              type="button"
              className="icon-button provider-model-remove"
              aria-label={`移除模型 ${index + 1}`}
              onClick={() => setModels((current) => current.filter((_, position) => position !== index))}
              disabled={models.length <= 1}
            >
              <Icon name="trash" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="button provider-model-add"
          onClick={() =>
            setModels((current) => [
              ...current,
              { ...emptyModelDraft(), thinkingPreset: defaultThinkingPreset(protocol) },
            ])
          }
        >
          <Icon name="plus" size={14} />
          添加模型
        </button>
      </div>

      {error ? <div className="provider-form-error">{error}</div> : null}
      {modelErrors.length > 0 ? (
        <ul className="provider-model-errors">
          {modelErrors.map((item) => (
            <li key={item.modelId}>
              <code>{item.modelId}</code>：{item.error}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="settings-card-actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? "创建中…" : "创建自定义 Provider"}
        </button>
      </div>
    </form>
  );
}

export function ModelDraftFields({
  value,
  protocol,
  onChange,
  idReadOnly = false,
}: {
  value: CustomModelDraft;
  protocol: string;
  onChange: (patch: Partial<CustomModelDraft>) => void;
  idReadOnly?: boolean;
}) {
  const preset = String(value.thinkingPreset || defaultThinkingPreset(protocol));
  return (
    <div className="model-draft-fields">
      <div className="model-draft-row">
        <label className="model-draft-id">
          <span>模型 ID</span>
          <input
            type="text"
            value={value.id}
            readOnly={idReadOnly}
            placeholder="例如 deepseek-chat"
            onChange={(event) => onChange({ id: event.target.value })}
          />
        </label>
        <label className="model-thinking-switch">
          <input
            type="checkbox"
            checked={value.thinking}
            onChange={(event) => onChange({ thinking: event.target.checked })}
          />
          <span>支持思考</span>
        </label>
      </div>
      {value.thinking ? (
        <div className="model-draft-row model-thinking-row">
          <label>
            <span>思考等级（逗号分隔，低 → 高）</span>
            <input
              type="text"
              value={value.thinkingLevels}
              placeholder="low, medium, high"
              onChange={(event) => onChange({ thinkingLevels: event.target.value })}
            />
          </label>
          <label>
            <span>请求映射</span>
            <select
              value={preset}
              onChange={(event) => {
                const next = event.target.value as ThinkingPresetId;
                onChange({
                  thinkingPreset: next,
                  thinkingLevels: levelsForPreset(value.thinkingLevels, next),
                  ...(next === "custom" && !value.thinkingMap
                    ? { thinkingMap: thinkingPresetMap(defaultThinkingPreset(protocol)) }
                    : {}),
                });
              }}
            >
              {THINKING_PRESETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <p className="model-draft-note">不发送思考参数；模型下拉只显示“关闭”。</p>
      )}
      <details className="model-draft-advanced">
        <summary>高级：上下文、输出上限与请求映射</summary>
        <div className="model-draft-row">
          <label>
            <span>上下文窗口（可选）</span>
            <input
              type="number"
              min={1}
              value={value.contextWindow ?? ""}
              placeholder="1000000"
              onChange={(event) => onChange({ contextWindow: event.target.value })}
            />
          </label>
          <label>
            <span>最大输出 tokens（可选）</span>
            <input
              type="number"
              min={1}
              value={value.maxOutputTokens ?? ""}
              placeholder="128000"
              onChange={(event) => onChange({ maxOutputTokens: event.target.value })}
            />
          </label>
        </div>
        {value.thinking && preset === "custom" ? (
          <label className="model-draft-map">
            <span>思考参数映射（JSON 或 CEL，使用 reasoningLevel 变量）</span>
            <textarea
              rows={5}
              value={value.thinkingMap}
              onChange={(event) => onChange({ thinkingMap: event.target.value })}
            />
          </label>
        ) : value.thinking ? (
          <pre className="model-draft-map-preview">
            {thinkingPresetMap(preset, value.thinkingMap)}
          </pre>
        ) : null}
      </details>
    </div>
  );
}

export function ProviderEditor({
  provider,
  revision,
  onSave,
  onAddModel,
  onSaveModel,
  onDeleteModel,
  onSetModelEnabled,
  onDeleteProvider,
  onTestModel,
}: {
  provider: any;
  revision: number;
} & Pick<
  ProviderFormCallbacks,
  "onSave" | "onAddModel" | "onSaveModel" | "onDeleteModel" | "onSetModelEnabled" | "onDeleteProvider" | "onTestModel"
>) {
  const effectiveApi = provider?.effectiveConfig?.api ?? provider?.effectiveBuiltinConfig?.api ?? {};
  const [name, setName] = useState(String(provider?.providerName ?? ""));
  const [protocol, setProtocol] = useState(String(effectiveApi?.type ?? "anthropic-messages"));
  const [baseUrl, setBaseUrl] = useState(String(effectiveApi?.baseUrl ?? ""));
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newModel, setNewModel] = useState<CustomModelDraft>(() => ({
    ...emptyModelDraft(),
    thinkingPreset: defaultThinkingPreset(String(effectiveApi?.type ?? "anthropic-messages")),
  }));

  const models = Array.isArray(provider?.models) ? provider.models : [];
  const hasModels = models.length > 0;
  const keyed = providerKeyConfigured(provider);

  const saveProvider = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const config = buildProviderOverlay(provider, { apiKey, baseUrl, protocol });
      await onSave(provider.providerId, config, {
        providerName: name.trim() || provider.providerName,
        templateId: provider.templateId,
        enabled: provider.enabled,
      });
      setApiKey("");
      setNotice("已保存；模型下拉会自动刷新。");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const addModel = async () => {
    setError(undefined);
    setNotice(undefined);
    try {
      const config = buildModelConfig(newModel, protocol);
      await onAddModel(provider.providerId, newModel.id.trim(), config);
      setNewModel({
        ...emptyModelDraft(),
        thinkingPreset: defaultThinkingPreset(protocol),
      });
      setAdding(false);
      setNotice("模型已添加。");
    } catch (cause) {
      setError(errorText(cause));
    }
  };

  return (
    <div className="provider-editor">
      <form className="provider-editor-basic" onSubmit={(event) => void saveProvider(event)}>
        <div className="provider-editor-grid">
          <label>
            <span>名称</span>
            <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            <span>API 协议</span>
            <select value={protocol} onChange={(event) => setProtocol(event.target.value)}>
              {CUSTOM_PROTOCOLS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Base URL</span>
            <input
              type="text"
              value={baseUrl}
              placeholder={effectiveApi?.baseUrl ?? protocolOption(protocol).baseUrlPlaceholder}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </label>
          <label>
            <span>{keyed ? "新 API Key（留空保留）" : "API Key（可留空）"}</span>
            <input
              type="password"
              autoComplete="off"
              value={apiKey}
              placeholder={keyed ? "已配置，留空保留" : "未配置"}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </label>
        </div>
        <div className="provider-editor-meta">
          <code>{provider.providerId}</code>
          <span>{models.length} 个模型</span>
          {!keyed ? <span className="provider-badge error">未配置 Key</span> : null}
          {!hasModels ? <span className="provider-badge error">无模型</span> : null}
        </div>
        {error ? <div className="provider-form-error">{error}</div> : null}
        {notice ? <div className="provider-form-notice">{notice}</div> : null}
        <div className="provider-editor-actions">
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? "保存中…" : "保存 Provider"}
          </button>
          {confirmDelete ? (
            <button
              type="button"
              className="button danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                try {
                  await onDeleteProvider(provider.providerId);
                } catch (cause) {
                  setError(errorText(cause));
                  setConfirmDelete(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              确认删除
            </button>
          ) : (
            <button type="button" className="button" onClick={() => setConfirmDelete(true)}>
              删除 Provider
            </button>
          )}
          {confirmDelete ? (
            <button type="button" className="button" onClick={() => setConfirmDelete(false)}>
              取消删除
            </button>
          ) : null}
        </div>
      </form>

      <div className="provider-model-list">
        <div className="provider-model-list-head">
          <strong>模型</strong>
          <span>{models.length} 个</span>
        </div>
        {models.map((model: any) => (
          <ProviderModelRow
            key={model.modelId}
            providerId={provider.providerId}
            protocol={protocol}
            revision={revision}
            model={model}
            onSaveModel={onSaveModel}
            onDeleteModel={onDeleteModel}
            onSetEnabled={onSetModelEnabled}
            onTest={onTestModel}
          />
        ))}
        {!hasModels ? <p className="provider-form-hint">还没有模型；添加至少一个模型后才能使用。</p> : null}
        {adding ? (
          <div className="provider-model-draft provider-model-new">
            <ModelDraftFields
              value={newModel}
              protocol={protocol}
              onChange={(patch) => setNewModel((current) => ({ ...current, ...patch }))}
            />
            <div className="provider-model-new-actions">
              <button type="button" className="button primary" onClick={() => void addModel()}>
                添加
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setAdding(false);
                  setNewModel({
                    ...emptyModelDraft(),
                    thinkingPreset: defaultThinkingPreset(protocol),
                  });
                }}
              >
                取消
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="button provider-model-add" onClick={() => setAdding(true)}>
            <Icon name="plus" size={14} />
            添加模型
          </button>
        )}
      </div>
    </div>
  );
}

function ProviderModelRow({
  providerId,
  protocol,
  revision,
  model,
  onSaveModel,
  onDeleteModel,
  onSetEnabled,
  onTest,
}: {
  providerId: string;
  protocol: string;
  revision: number;
  model: any;
  onSaveModel: ProviderFormCallbacks["onSaveModel"];
  onDeleteModel: ProviderFormCallbacks["onDeleteModel"];
  onSetEnabled: ProviderFormCallbacks["onSetModelEnabled"];
  onTest: ProviderFormCallbacks["onTestModel"];
}) {
  const [draft, setDraft] = useState<CustomModelDraft>(() => modelToDraft(model, protocol));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string>();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setDraft(modelToDraft(model, protocol));
  }, [model, protocol]);

  const save = async () => {
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const config = buildModelConfig(draft, protocol);
      await onSaveModel({
        providerId,
        originalModelId: model.modelId,
        nextModelId: draft.id.trim() || model.modelId,
        config,
        basedOnRevision: revision,
      });
      setNotice("模型已保存。");
      setExpanded(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(undefined);
    try {
      const result = await onTest(providerId, model.modelId);
      setTestResult(result.success ? "连接成功" : `连接失败：${result.message ?? "未知错误"}`);
    } catch (cause) {
      setTestResult(`连接失败：${errorText(cause)}`);
    } finally {
      setTesting(false);
    }
  };

  const summary = `${modelThinkingSummary(model, protocol)}${
    modelContextSummary(model) ? ` · ${modelContextSummary(model)}` : ""
  }`;

  return (
    <div className={`provider-model-row${expanded ? " open" : ""}`}>
      <div className="provider-model-summary">
        <input
          type="checkbox"
          checked={model.enabled !== false}
          aria-label={`启用模型 ${model.modelId}`}
          onChange={(event) => {
            const enabled = event.target.checked;
            setError(undefined);
            void onSetEnabled(providerId, model.modelId, enabled).catch((cause) =>
              setError(errorText(cause)),
            );
          }}
        />
        <div className="provider-model-main">
          <code>{model.modelId}</code>
          <span className="provider-model-meta">
            {summary}
            {model.builtin ? " · 模板模型" : " · 个人模型"}
          </span>
        </div>
        {model.executable === false ? <span className="provider-badge error">不可用</span> : null}
        <button type="button" className="button tiny" onClick={() => void test()} disabled={testing}>
          {testing ? "测试中…" : "测试"}
        </button>
        <button
          type="button"
          className="button tiny"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "收起" : "编辑"}
        </button>
        {!model.builtin ? (
          <button
            type="button"
            className="icon-button"
            aria-label={`删除模型 ${model.modelId}`}
            onClick={() => void onDeleteModel(providerId, model.modelId)}
          >
            <Icon name="trash" />
          </button>
        ) : null}
      </div>
      {testResult ? (
        <div className={testResult === "连接成功" ? "provider-form-notice" : "provider-form-error"}>
          {testResult}
        </div>
      ) : null}
      {model.issues?.length ? (
        <ul className="provider-issues">
          {model.issues.map((issue: any, index: number) => (
            <li key={`${issue.path ?? "issue"}-${index}`}>
              {issue.path ? `${issue.path}: ` : ""}
              {issue.message}
            </li>
          ))}
        </ul>
      ) : null}
      {expanded ? (
        <div className="provider-model-editor">
          <ModelDraftFields
            value={draft}
            protocol={protocol}
            idReadOnly={Boolean(model.builtin)}
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
          />
          {error ? <div className="provider-form-error">{error}</div> : null}
          {notice ? <div className="provider-form-notice">{notice}</div> : null}
          <div className="provider-model-editor-actions">
            <button type="button" className="button primary" onClick={() => void save()} disabled={busy}>
              {busy ? "保存中…" : "保存模型"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
