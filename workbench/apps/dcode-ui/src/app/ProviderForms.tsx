import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
import {
  buildNewProviderConfig,
  buildProviderOverlay,
  providerKeyConfigured,
  providerTemplateLabel,
} from "../zcode/providers";
import {
  providerPresetBadge,
  providerProtocolLabel,
  remainingProviderTemplates,
  resolveProviderPresets,
} from "../zcode/providerPresets";
import {
  missingPlanModels,
  planModelCatalogFor,
  planModelConfig,
  planModelSummary,
  type PlanModelEntry,
} from "../zcode/planModelCatalog";
import {
  levelsForPreset,
  modelContextSummary,
  modelDraftSummary,
  modelThinkingSummary,
  modelToDraft,
} from "./providerDraft";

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
  /** 返回新建 Provider 的 providerId：模板同名时它可能与 templateId 不同。 */
  onCreate: (input: ProviderCreateInput) => Promise<{ providerId: string }>;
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

/**
 * Password field with a show/hide action. The draft never leaves the browser
 * through this component; the parent decides when to persist it.
 */
function SecretInput({
  value,
  onChange,
  placeholder,
  disabled,
  invalid,
  autoFocus,
  inputRef,
  ariaLabel = "API Key",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  ariaLabel?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    // 切换模板会清空草稿；隐藏状态必须一起复位，避免下一把 Key 直接明文显示。
    if (!value) setRevealed(false);
  }, [value]);
  return (
    <div className="secret-input">
      <input
        ref={inputRef}
        type={revealed && value ? "text" : "password"}
        autoComplete="new-password"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          type="button"
          className="secret-toggle"
          aria-label={revealed ? "隐藏密钥" : "显示密钥"}
          aria-pressed={revealed}
          disabled={disabled}
          onClick={() => setRevealed((current) => !current)}
        >
          <Icon name={revealed ? "eye-off" : "eye"} size={14} />
        </button>
      ) : null}
    </div>
  );
}

function secretPlaceholder(templateName?: string): string {
  return templateName ? `粘贴 ${templateName} 的 API Key` : "粘贴 API Key";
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
} & Pick<ProviderFormCallbacks, "onCreate" | "onCreateCustom" | "onAddModel">) {
  const [mode, setMode] = useState<"template" | "custom">(() =>
    templates.length === 0 ? "custom" : "template",
  );
  return (
    <div className="settings-card provider-create">
      <div className="settings-card-head">
        <div>
          <h3>添加 Provider</h3>
          <p>从内置模板填一个 API Key，或自定义任意 OpenAI / Anthropic 兼容端点。</p>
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
          从模板添加
          <span>{templates.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "custom"}
          className={mode === "custom" ? "provider-mode active" : "provider-mode"}
          onClick={() => setMode("custom")}
        >
          自定义 API
        </button>
      </div>

      <div className="provider-create-panels">
        <div
          className="provider-create-panel"
          data-mode="template"
          hidden={mode !== "template"}
        >
          <TemplateProviderForm
            templates={templates}
            loading={loading}
            onClose={onClose}
            onCreate={callbacks.onCreate}
            onAddModel={callbacks.onAddModel}
          />
        </div>
        <div className="provider-create-panel" data-mode="custom" hidden={mode !== "custom"}>
          {!loading && templates.length === 0 ? (
            <p className="provider-form-hint">未加载到内置模板；可以直接填写自定义端点。</p>
          ) : null}
          <CustomProviderForm onClose={onClose} onCreateCustom={callbacks.onCreateCustom} />
        </div>
      </div>
    </div>
  );
}

function TemplateProviderForm({
  templates,
  loading,
  onClose,
  onCreate,
  onAddModel,
}: {
  templates: readonly any[];
  loading: boolean;
  onClose: () => void;
  onCreate: ProviderFormCallbacks["onCreate"];
  onAddModel: ProviderFormCallbacks["onAddModel"];
}) {
  const [templateId, setTemplateId] = useState("");
  const [providerName, setProviderName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [keyError, setKeyError] = useState<string>();
  const [addPlanModels, setAddPlanModels] = useState(true);
  const [created, setCreated] = useState(false);
  const keyRef = useRef<HTMLInputElement>(null);
  const { groups, recommendedIds } = useMemo(
    () => resolveProviderPresets(templates),
    [templates],
  );
  const remaining = useMemo(
    () => remainingProviderTemplates(templates, recommendedIds),
    [recommendedIds, templates],
  );
  const curated = useMemo(
    () => groups.flatMap((group) => group.presets),
    [groups],
  );
  const activeTemplateId = templateId || curated[0]?.templateId || templates[0]?.templateId || "";
  const selectedPreset = curated.find((preset) => preset.templateId === activeTemplateId);
  const planEntries = useMemo(
    () => planModelCatalogFor(activeTemplateId),
    [activeTemplateId],
  );

  const template = templates.find((item: any) => item.templateId === activeTemplateId);
  const apiType = template?.config?.api?.type;
  const accessType = template?.config?.access?.type;
  const modelIds: string[] = Array.isArray(template?.config?.builtinModelIds)
    ? template.config.builtinModelIds.map((modelId: unknown) => String(modelId))
    : [];
  const flavor = selectedPreset?.flavor ?? (accessType === "zhipu-coding-plan-api-key" ? "plan" : "api");
  const badge = selectedPreset?.badge ?? providerPresetBadge(flavor);
  const title = selectedPreset?.title ?? (template ? providerTemplateLabel(template) : "选择模板");
  const endpoint = selectedPreset?.baseUrl ?? String(template?.config?.api?.baseUrl ?? "");
  const keyManagementUrl = String(template?.config?.access?.apiKeyManagementUrl ?? "");

  const selectTemplate = (nextId: string) => {
    setTemplateId(nextId);
    // Key 与端点绑定，切模板必须清空，避免把 A 厂商的 Key 发给 B 厂商。
    setApiKey("");
    setBaseUrl("");
    setKeyError(undefined);
    setError(undefined);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Provider 已经建好时，按钮只负责关闭：重复提交会再建一个同名 Provider。
    if (created) {
      onClose();
      return;
    }
    setError(undefined);
    setKeyError(undefined);
    if (!apiKey.trim()) {
      setKeyError("请输入 API Key");
      keyRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const initialConfig = buildNewProviderConfig(template, { apiKey, baseUrl });
      const result = await onCreate({
        templateId: activeTemplateId,
        ...(providerName.trim() ? { providerName: providerName.trim() } : {}),
        initialConfig,
      });
      setCreated(true);
      if (planEntries.length > 0 && addPlanModels) {
        // 逐个添加：一个模型被厂商拒绝不能连累其余模型，失败项留在编辑器里重试。
        const failures: string[] = [];
        for (const entry of planEntries) {
          try {
            await onAddModel(result.providerId, entry.modelId, planModelConfig(entry));
          } catch (cause) {
            failures.push(`${entry.modelId}（${errorText(cause)}）`);
          }
        }
        if (failures.length > 0) {
          setError(
            `Provider 已创建，但套餐模型未全部添加：${failures.join("；")}。可在 Provider 编辑里重试。`,
          );
          return;
        }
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
      {loading && templates.length === 0 ? (
        <p className="provider-form-hint">正在加载内置模板…</p>
      ) : null}
      {!loading && templates.length === 0 ? (
        <p className="provider-form-hint">
          未加载到内置模板；可以直接切到“自定义 API”填写端点。
        </p>
      ) : null}

      <label className="provider-template-select">
        <span>模板</span>
        <select
          value={activeTemplateId}
          onChange={(event) => selectTemplate(event.target.value)}
          disabled={templates.length === 0}
        >
          {groups.map((group) => (
            <optgroup key={group.vendor} label={group.vendor}>
              {group.presets.map((preset) => (
                <option key={preset.templateId} value={preset.templateId}>
                  {preset.title} · {preset.badge} · {preset.modelCount} 个模型
                </option>
              ))}
            </optgroup>
          ))}
          {remaining.length > 0 ? (
            <optgroup label={`全部模板（${remaining.length}）`}>
              {remaining.map((item: any) => (
                <option key={item.templateId} value={item.templateId}>
                  {providerTemplateLabel(item)} ·{" "}
                  {Array.isArray(item?.config?.builtinModelIds)
                    ? item.config.builtinModelIds.length
                    : 0}{" "}
                  个模型
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>

      {template ? (
        <div className="provider-template-summary" aria-label="所选模板">
          <div className="provider-template-head">
            <span className={`provider-preset-badge ${flavor}`}>{badge}</span>
            <strong>{title}</strong>
            <code>{activeTemplateId}</code>
          </div>
          <div className="provider-template-meta">
            <span>{protocolLabel(apiType)}</span>
            <span>{modelIds.length} 个模板模型</span>
          </div>
          <code className="provider-template-endpoint">{endpoint || "未提供默认端点"}</code>
          {modelIds.length > 0 ? (
            <div className="provider-template-models">
              {modelIds.slice(0, 6).map((modelId) => (
                <span key={modelId}>{modelId}</span>
              ))}
              {modelIds.length > 6 ? <span>…</span> : null}
            </div>
          ) : null}
          {planEntries.length > 0 ? (
            <div className="provider-template-plan">
              <p className="provider-form-hint">
                套餐新增模型（内置模板尚未收录，添加后写入你的 Provider 配置）：
              </p>
              <div className="provider-template-models">
                {planEntries.map((entry) => (
                  <span key={entry.modelId}>{entry.modelId}</span>
                ))}
              </div>
              <label className="provider-template-plan-toggle">
                <input
                  type="checkbox"
                  checked={addPlanModels}
                  onChange={(event) => setAddPlanModels(event.target.checked)}
                />
                <span>同时添加套餐新模型（{planEntries.length}）</span>
              </label>
            </div>
          ) : null}
          {keyManagementUrl ? (
            <a
              className="provider-template-keylink"
              href={keyManagementUrl}
              target="_blank"
              rel="noreferrer"
            >
              获取 API Key ↗
            </a>
          ) : null}
        </div>
      ) : null}

      <label className="provider-key-label">
        <span>
          API Key <em>必填</em>
        </span>
        <SecretInput
          value={apiKey}
          onChange={(value) => {
            setApiKey(value);
            setKeyError(undefined);
          }}
          placeholder={secretPlaceholder(template ? title : undefined)}
          invalid={Boolean(keyError)}
          inputRef={keyRef}
          disabled={busy || !activeTemplateId}
          ariaLabel="API Key"
        />
        {keyError ? (
          <span className="provider-form-field-error" role="alert">
            {keyError}
          </span>
        ) : (
          <span className="provider-form-field-hint">
            也可以稍后在 Provider 编辑里补填；未配置 Key 的 Provider 不可用于对话。
          </span>
        )}
      </label>

      <details className="provider-advanced">
        <summary>高级设置（显示名称、Base URL）</summary>
        <div className="provider-create-grid">
          <label>
            <span>显示名称（可选）</span>
            <input
              type="text"
              value={providerName}
              placeholder={title}
              onChange={(event) => setProviderName(event.target.value)}
            />
          </label>
          <label>
            <span>Base URL 覆盖（可选）</span>
            <input
              type="text"
              value={baseUrl}
              placeholder={endpoint || "仅中转/代理需要覆盖"}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </label>
        </div>
        <p className="provider-form-hint">
          模型与请求协议由模板提供；只有中转或代理场景才需要改 Base URL。
        </p>
      </details>

      {error ? <div className="provider-form-error">{error}</div> : null}
      <div className="settings-card-actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button type="submit" className="button primary" disabled={busy || !activeTemplateId}>
          {busy ? "添加中…" : created ? "完成" : "添加 Provider"}
        </button>
      </div>
    </form>
  );
}

function protocolLabel(type: string | undefined): string {
  return providerProtocolLabel(type);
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
  const [expandedModels, setExpandedModels] = useState<boolean[]>([true]);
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
  const toggleModel = (index: number) => {
    setExpandedModels((current) =>
      current.map((value, position) => (position === index ? !value : value)),
    );
  };
  const addModel = () => {
    setModels((current) => [
      ...current,
      { ...emptyModelDraft(), thinkingPreset: defaultThinkingPreset(protocol) },
    ]);
    setExpandedModels((current) => [...current, true]);
  };
  const removeModel = (index: number) => {
    setModels((current) => current.filter((_, position) => position !== index));
    setExpandedModels((current) => current.filter((_, position) => position !== index));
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
        连接中转站、自建网关或本地模型。协议决定请求格式；模型至少填写一个。
      </p>
      <div className="provider-create-grid">
        <label>
          <span>显示名称</span>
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
          <SecretInput
            value={apiKey}
            onChange={setApiKey}
            placeholder="sk-..."
            ariaLabel="API Key"
          />
        </label>
      </div>
      <p className="provider-form-hint">
        核心要求非空 API Key 才可对话；本地无鉴权端点可填任意占位值。留空会保存为不可执行的草稿。
      </p>

      <div className="provider-model-list">
        <div className="provider-model-list-head">
          <strong>模型</strong>
          <span>{models.length} 个</span>
        </div>
        {models.map((model, index) => (
          <div className="provider-model-draft" key={index}>
            <div className="model-draft-summary">
              <button
                type="button"
                className="model-draft-toggle"
                aria-expanded={expandedModels[index] !== false}
                onClick={() => toggleModel(index)}
              >
                <Icon
                  name={expandedModels[index] !== false ? "chevron-down" : "chevron-right"}
                  size={14}
                />
                <code>{model.id.trim() || "新模型"}</code>
                <span className="model-draft-meta">{modelDraftSummary(model)}</span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`移除模型 ${index + 1}`}
                onClick={() => removeModel(index)}
                disabled={models.length <= 1}
              >
                <Icon name="trash" />
              </button>
            </div>
            {expandedModels[index] !== false ? (
              <ModelDraftFields
                value={model}
                protocol={protocol}
                onChange={(patch) => patchModel(index, patch)}
                onPresetChange={(preset) => changePreset(index, preset)}
              />
            ) : null}
          </div>
        ))}
        <button type="button" className="button provider-model-add" onClick={addModel}>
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
  onPresetChange,
  idReadOnly = false,
}: {
  value: CustomModelDraft;
  protocol: string;
  onChange: (patch: Partial<CustomModelDraft>) => void;
  onPresetChange?: (preset: ThinkingPresetId) => void;
  idReadOnly?: boolean;
}) {
  const preset = String(value.thinkingPreset || defaultThinkingPreset(protocol));
  const changePreset = (next: ThinkingPresetId) => {
    if (onPresetChange) {
      onPresetChange(next);
      return;
    }
    onChange({
      thinkingPreset: next,
      thinkingLevels: levelsForPreset(value.thinkingLevels, next),
      ...(next === "custom" && !value.thinkingMap
        ? { thinkingMap: thinkingPresetMap(defaultThinkingPreset(protocol)) }
        : {}),
    });
  };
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
        <div className="model-draft-row">
          <label>
            <span>思考等级（逗号分隔，低 → 高）</span>
            <input
              type="text"
              value={value.thinkingLevels}
              placeholder="low, medium, high"
              onChange={(event) => onChange({ thinkingLevels: event.target.value })}
            />
          </label>
          <p className="model-draft-note">
            请求映射按协议自动匹配；需要改写时在下方“高级”里调整。
          </p>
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
        {value.thinking ? (
          <>
            <label>
              <span>请求映射</span>
              <select
                value={preset}
                onChange={(event) => changePreset(event.target.value as ThinkingPresetId)}
              >
                {THINKING_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            {preset === "custom" ? (
              <label className="model-draft-map">
                <span>思考参数映射（JSON 或 CEL，使用 reasoningLevel 变量）</span>
                <textarea
                  rows={5}
                  value={value.thinkingMap}
                  onChange={(event) => onChange({ thinkingMap: event.target.value })}
                />
              </label>
            ) : (
              <pre className="model-draft-map-preview">
                {thinkingPresetMap(preset, value.thinkingMap)}
              </pre>
            )}
          </>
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
  const initialBaseUrl = String(effectiveApi?.baseUrl ?? "");
  const initialProtocol = String(effectiveApi?.type ?? "anthropic-messages");
  const isTemplate = Boolean(provider?.templateId);
  const [name, setName] = useState(String(provider?.providerName ?? ""));
  const [protocol, setProtocol] = useState(initialProtocol);
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl);
  const [apiKey, setApiKey] = useState("");
  const [keyEditing, setKeyEditing] = useState(false);
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newModel, setNewModel] = useState<CustomModelDraft>(() => ({
    ...emptyModelDraft(),
    thinkingPreset: defaultThinkingPreset(initialProtocol),
  }));

  const models = Array.isArray(provider?.models) ? provider.models : [];
  const hasModels = models.length > 0;
  const keyed = providerKeyConfigured(provider);
  const showSavedKey = keyed && !keyEditing && !clearKey;
  // 套餐新模型：内置模板还没收录、但厂商已经开放的模型；已有成员按大小写不敏感剔除。
  const planEntries = useMemo(
    () =>
      missingPlanModels(
        provider?.templateId,
        models.map((model: any) => String(model?.modelId ?? "")),
      ),
    [models, provider?.templateId],
  );
  const [planBusy, setPlanBusy] = useState<string>();

  const addPlanModel = async (entry: PlanModelEntry) => {
    setError(undefined);
    setNotice(undefined);
    setPlanBusy(entry.modelId);
    try {
      await onAddModel(provider.providerId, entry.modelId, planModelConfig(entry));
      setNotice(`已添加 ${entry.modelId}。`);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPlanBusy(undefined);
    }
  };

  const addAllPlanModels = async () => {
    setError(undefined);
    setNotice(undefined);
    setPlanBusy("__all__");
    const failures: string[] = [];
    let added = 0;
    for (const entry of planEntries) {
      try {
        await onAddModel(provider.providerId, entry.modelId, planModelConfig(entry));
        added += 1;
      } catch (cause) {
        failures.push(`${entry.modelId}（${errorText(cause)}）`);
      }
    }
    setNotice(
      failures.length > 0
        ? `已添加 ${added} 个；失败 ${failures.join("；")}`
        : `已添加 ${added} 个套餐模型。`,
    );
    setPlanBusy(undefined);
  };

  const beginReplaceKey = () => {
    setKeyEditing(true);
    setClearKey(false);
    setApiKey("");
    setError(undefined);
    setNotice(undefined);
  };

  const stageClearKey = () => {
    setKeyEditing(true);
    setClearKey(true);
    setApiKey("");
    setError(undefined);
    setNotice("保存后将清除已配置的 API Key。");
  };

  const cancelKeyChange = () => {
    setKeyEditing(false);
    setClearKey(false);
    setApiKey("");
    setError(undefined);
    setNotice(undefined);
  };

  const saveProvider = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const nextBaseUrl = baseUrl.trim();
      const config = buildProviderOverlay(provider, {
        ...(apiKey.trim() ? { apiKey } : {}),
        ...(clearKey && !apiKey.trim() ? { clearApiKey: true } : {}),
        ...(nextBaseUrl && nextBaseUrl !== initialBaseUrl ? { baseUrl: nextBaseUrl } : {}),
        // A template decides its own wire protocol; only a custom Provider may
        // change it without invalidating the template's model rules.
        ...(!isTemplate && protocol !== initialProtocol ? { protocol } : {}),
      });
      await onSave(provider.providerId, config, {
        providerName: name.trim() || provider.providerName,
        templateId: provider.templateId,
        enabled: provider.enabled,
      });
      setApiKey("");
      setKeyEditing(false);
      setClearKey(false);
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
      <div className="provider-editor-head">
        <strong>{provider.providerName}</strong>
        <code>{provider.providerId}</code>
        {isTemplate ? <span className="provider-badge">模板 {provider.templateId}</span> : null}
        {isTemplate ? (
          <span className="provider-badge">协议 · {protocolLabel(protocol)}</span>
        ) : null}
        {!keyed ? <span className="provider-badge error">Key 未配置</span> : null}
        {!hasModels ? <span className="provider-badge error">无模型</span> : null}
      </div>

      <form className="provider-editor-basic" onSubmit={(event) => void saveProvider(event)}>
        <div className="provider-key-field">
          <span className="provider-key-title">
            API Key {keyed ? <em>已配置</em> : <em className="warn">未配置</em>}
          </span>
          {showSavedKey ? (
            <div className="provider-key-saved">
              <code aria-label="已保存的 API Key">••••••••</code>
              <button
                type="button"
                className="icon-button"
                aria-label="更换 API Key"
                title="更换 API Key"
                onClick={beginReplaceKey}
              >
                <Icon name="edit" size={14} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="清除 API Key"
                title="清除 API Key"
                onClick={stageClearKey}
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
          ) : (
            <SecretInput
              value={apiKey}
              onChange={(value) => {
                setApiKey(value);
                if (value.trim()) setClearKey(false);
              }}
              placeholder={keyed ? "输入新的 API Key（留空保留原值）" : "粘贴 API Key"}
              disabled={busy}
              autoFocus={keyEditing}
            />
          )}
          {clearKey ? (
            <p className="provider-form-notice">
              保存后将清除 Key；Provider 会变为不可执行，直到重新填写。
              <button type="button" className="text-action" onClick={cancelKeyChange}>
                撤销
              </button>
            </p>
          ) : keyEditing ? (
            <button type="button" className="text-action" onClick={cancelKeyChange}>
              取消更换
            </button>
          ) : null}
        </div>

        {isTemplate ? (
          <details className="provider-editor-advanced">
            <summary>高级设置（显示名称、Base URL）</summary>
            <div className="provider-editor-grid">
              <label>
                <span>显示名称</span>
                <input type="text" value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                <span>Base URL 覆盖</span>
                <input
                  type="text"
                  value={baseUrl}
                  placeholder={initialBaseUrl || protocolOption(protocol).baseUrlPlaceholder}
                  onChange={(event) => setBaseUrl(event.target.value)}
                />
              </label>
            </div>
            <p className="provider-form-hint">
              协议：{protocolLabel(protocol)}（由模板决定，不可修改）
            </p>
          </details>
        ) : (
          <div className="provider-editor-grid">
            <label>
              <span>显示名称</span>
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
                placeholder={initialBaseUrl || protocolOption(protocol).baseUrlPlaceholder}
                onChange={(event) => setBaseUrl(event.target.value)}
              />
            </label>
          </div>
        )}

        {error ? <div className="provider-form-error">{error}</div> : null}
        {notice ? <div className="provider-form-notice">{notice}</div> : null}
        <div className="provider-editor-actions">
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? "保存中…" : "保存 Provider"}
          </button>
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

      {planEntries.length > 0 ? (
        <div className="provider-plan-models">
          <div className="provider-model-list-head">
            <strong>套餐新模型</strong>
            <span>{planEntries.length} 个</span>
          </div>
          <p className="provider-form-hint">
            内置模板尚未收录这些模型，但厂商套餐已经开放；添加后会写入你的 Provider 配置。
          </p>
          {planEntries.map((entry) => (
            <div key={entry.modelId} className="provider-plan-model">
              <div className="provider-plan-model-text">
                <code>{entry.modelId}</code>
                <span>{entry.note}</span>
                <span>{planModelSummary(entry)}</span>
              </div>
              <button
                type="button"
                className="button"
                disabled={Boolean(planBusy)}
                onClick={() => void addPlanModel(entry)}
              >
                {planBusy === entry.modelId ? "添加中…" : "添加"}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="button provider-model-add"
            disabled={Boolean(planBusy)}
            onClick={() => void addAllPlanModels()}
          >
            <Icon name="plus" size={14} />
            全部添加
          </button>
        </div>
      ) : null}

      <details className="provider-editor-danger">
        <summary>删除 Provider</summary>
        <p className="provider-form-hint">
          只删除这个 Provider 的个人配置；内置模板仍可在“添加 Provider”里重新选择。
        </p>
        <div className="provider-editor-actions">
          {confirmDelete ? (
            <>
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
              <button type="button" className="button" onClick={() => setConfirmDelete(false)}>
                取消删除
              </button>
            </>
          ) : (
            <button type="button" className="button danger" onClick={() => setConfirmDelete(true)}>
              删除 Provider
            </button>
          )}
        </div>
      </details>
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
        <button
          type="button"
          className="provider-model-toggle"
          aria-expanded={expanded}
          aria-label={`模型选项 ${model.modelId}`}
          onClick={() => setExpanded((value) => !value)}
        >
          <code>{model.modelId}</code>
          <span className="provider-model-meta">
            {summary}
            {model.builtin ? " · 模板模型" : " · 个人模型"}
          </span>
          <Icon
            name={expanded ? "chevron-down" : "chevron-right"}
            size={14}
            className="provider-model-chevron"
          />
        </button>
        {model.executable === false ? <span className="provider-badge error">不可用</span> : null}
        <button type="button" className="button tiny" onClick={() => void test()} disabled={testing}>
          {testing ? "测试中…" : "测试"}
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
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                setDraft(modelToDraft(model, protocol));
                setError(undefined);
                setNotice(undefined);
                setExpanded(false);
              }}
            >
              取消
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
