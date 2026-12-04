import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ProviderSettingsView } from "@zcode/services";
import { Icon } from "../components/Icon";
import { AboutPanel } from "./AboutPanel";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import {
  accountStatusLabel,
  buildNewProviderConfig,
  buildProviderOverlay,
  filterProviders,
  providerKeyConfigured,
  providerKind,
  providerModelNames,
  providerModelTotal,
  providerTemplateLabel,
} from "../zcode/providers";
import { remainingProviderTemplates, resolveProviderPresets } from "../zcode/providerPresets";

type SettingsSection = "providers" | "about" | "diagnostics";

const SECTION_KEY = "dcode-settings-section:v1";

const SECTIONS: Array<{ id: SettingsSection; label: string; icon: "workspace" | "info" | "alert" }> = [
  { id: "providers", label: "模型与 Provider", icon: "workspace" },
  { id: "about", label: "关于", icon: "info" },
  { id: "diagnostics", label: "诊断", icon: "alert" },
];

export interface SettingsPanelProps {
  settings?: ProviderSettingsView;
  loading: boolean;
  error?: string;
  onRefresh: () => void;
  onCreate: (input: {
    templateId: string;
    providerName?: string;
    initialConfig: Record<string, any>;
  }) => Promise<void>;
  onSave: (
    providerId: string,
    config: Record<string, any>,
    metadata?: { providerName?: string; templateId?: string; enabled?: boolean },
  ) => Promise<void>;
}

export function SettingsPanel({
  settings,
  loading,
  error,
  onRefresh,
  onCreate,
  onSave,
}: SettingsPanelProps) {
  const [section, setSection] = useState<SettingsSection>(() => {
    try {
      const stored = localStorage.getItem(SECTION_KEY);
      return SECTIONS.some((item) => item.id === stored) ? (stored as SettingsSection) : "providers";
    } catch {
      return "providers";
    }
  });
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const providers = settings?.providers ?? [];
  const templates = settings?.providerTemplates ?? [];
  const personal = providers.filter((provider) => {
    const kind = providerKind(provider);
    return kind === "template" || kind === "custom";
  });
  const configured = personal.filter((provider) => providerKeyConfigured(provider)).length;
  const filtered = useMemo(() => filterProviders(providers, query), [providers, query]);

  useEffect(() => {
    try {
      localStorage.setItem(SECTION_KEY, section);
    } catch {
      /* 设置分区记忆不是关键路径。 */
    }
  }, [section]);

  return (
    <section className="settings-view" aria-label="设置">
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="设置分区">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={section === item.id ? "settings-nav-item active" : "settings-nav-item"}
              aria-current={section === item.id ? "page" : undefined}
              onClick={() => setSection(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.id === "providers" && providers.length > 0 ? (
                <span className="settings-nav-count">{providers.length}</span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="settings-content">
          {section === "providers" ? (
            <>
              <div className="settings-section-head">
                <div>
                  <h2>模型与 Provider</h2>
                  <p>
                    {providers.length} 个 Provider · {configured} 个个人 Key 已配置
                  </p>
                </div>
                <div className="settings-actions">
                  <label className="settings-search">
                    <Icon name="search" size={14} />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="搜索 Provider 或模型"
                      aria-label="搜索 Provider 或模型"
                    />
                  </label>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => setAdding((value) => !value)}
                  >
                    <Icon name="plus" size={14} />
                    {adding ? "收起" : "添加 Provider"}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="刷新 Provider"
                    onClick={onRefresh}
                    disabled={loading}
                  >
                    <Icon name="refresh" className={loading ? "spinning" : undefined} />
                  </button>
                </div>
              </div>

              <p className="settings-hint">
                API Key 只保存在本机 gitignored 数据目录；保存后如模型下拉未更新，请重启 dcode
                Server。
              </p>

              {error ? (
                <div className="error-banner" role="alert">
                  {error}
                </div>
              ) : null}

              {adding ? (
                <ProviderCreateForm
                  templates={templates}
                  onCreate={onCreate}
                  onClose={() => setAdding(false)}
                />
              ) : null}

              {loading && providers.length === 0 ? (
                <div className="settings-empty">正在加载 Provider 配置…</div>
              ) : filtered.length === 0 ? (
                <div className="settings-empty">
                  {providers.length === 0
                    ? "还没有配置 Provider。"
                    : `没有匹配 “${query.trim()}” 的 Provider。`}
                </div>
              ) : (
                <ul className="provider-list">
                  {filtered.map((provider) => (
                    <ProviderRow key={provider.providerId} provider={provider} onSave={onSave} />
                  ))}
                </ul>
              )}
            </>
          ) : section === "about" ? (
            <AboutPanel />
          ) : (
            <DiagnosticsPanel />
          )}
        </div>
      </div>
    </section>
  );
}

function providerKindLabel(provider: any): string {
  const kind = providerKind(provider);
  if (kind === "account") return "账户登录";
  if (kind === "template") return `模板 ${provider.templateId}`;
  if (kind === "custom") return "个人自定义";
  return "内置";
}

function ProviderRow({
  provider,
  onSave,
}: {
  provider: any;
  onSave: SettingsPanelProps["onSave"];
}) {
  const [open, setOpen] = useState(false);
  const kind = providerKind(provider);
  const keyed = providerKeyConfigured(provider);
  const account = accountStatusLabel(provider.accountState);
  const models = providerModelNames(provider);
  const total = providerModelTotal(provider);
  const executable = provider.executable !== false;
  const unavailable = kind === "account" && provider.accountState?.availability !== "available";
  const tone = !executable || unavailable ? "error" : keyed || kind === "builtin" ? "ok" : "warn";
  const badge = !executable
    ? "不可执行"
    : kind === "account"
      ? (account ?? "账户")
      : kind === "builtin"
        ? "内置"
        : keyed
          ? "Key 已配置"
          : "Key 未配置";
  return (
    <li className={`provider-item${open ? " open" : ""}`}>
      <button
        type="button"
        className="provider-summary"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={`provider-dot ${tone}`} aria-hidden="true" />
        <span className="provider-main">
          <span className="provider-name">{provider.providerName}</span>
          <span className="provider-meta">
            {providerKindLabel(provider)} · {total} 个模型
            {models.length > 0 ? ` · ${models.slice(0, 3).join(", ")}` : ""}
            {total > Math.min(models.length, 3) ? " …" : ""}
          </span>
        </span>
        <span className={`provider-badge ${tone}`}>{badge}</span>
        <Icon name="chevron-down" className={open ? "provider-chevron open" : "provider-chevron"} />
      </button>

      {open ? (
        <div className="provider-detail">
          {provider.issues?.length ? (
            <ul className="provider-issues">
              {provider.issues.map((issue: any, index: number) => (
                <li key={`${issue.path ?? "issue"}-${index}`}>
                  {issue.path ? `${issue.path}: ` : ""}
                  {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
          {models.length > 0 ? (
            <div className="provider-models">
              <span>模型</span>
              <code title={models.join("\n")}>{models.join(", ")}</code>
            </div>
          ) : null}
          {kind === "template" || kind === "custom" ? (
            <ProviderEditor provider={provider} onSave={onSave} />
          ) : (
            <p className="provider-note">
              {kind === "account"
                ? "由账户登录提供，凭据由 ZCode 账户体系统一管理。"
                : "由内置 Provider 配置提供，无需在此填写 Key。"}
            </p>
          )}
        </div>
      ) : null}
    </li>
  );
}

function ProviderEditor({
  provider,
  onSave,
}: {
  provider: any;
  onSave: SettingsPanelProps["onSave"];
}) {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const config = buildProviderOverlay(provider, { apiKey, baseUrl });
      await onSave(provider.providerId, config, {
        providerName: provider.providerName,
        templateId: provider.templateId,
        enabled: provider.enabled,
      });
      setApiKey("");
      setBaseUrl("");
      setNotice("已保存；如模型下拉未更新请重启 Server。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="provider-editor" onSubmit={(event) => void submit(event)}>
      <div className="provider-editor-head">更新 Key / Base URL</div>
      <div className="provider-editor-grid">
        <label>
          <span>新 API Key（留空保留原值）</span>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label>
          <span>Base URL（留空保留原值）</span>
          <input
            type="text"
            value={baseUrl}
            placeholder={provider?.effectiveConfig?.api?.baseUrl ?? ""}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
      </div>
      {error ? <div className="provider-form-error">{error}</div> : null}
      {notice ? <div className="provider-form-notice">{notice}</div> : null}
      <div className="provider-editor-actions">
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? "保存中…" : "保存"}
        </button>
      </div>
    </form>
  );
}

function ProviderCreateForm({
  templates,
  onCreate,
  onClose,
}: {
  templates: readonly any[];
  onCreate: SettingsPanelProps["onCreate"];
  onClose: () => void;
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
      setNotice("已创建 Provider；如模型下拉未更新请重启 Server。");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="settings-card provider-create" onSubmit={(event) => void submit(event)}>
      <div className="settings-card-head">
        <div>
          <h3>添加 Provider</h3>
          <p>先选常用模板（套餐 / API 直连），填入 Key 即用；更多模板可在下方展开。</p>
        </div>
        <button type="button" className="icon-button" aria-label="关闭添加表单" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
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
    </form>
  );
}
