import { useEffect, useMemo, useState } from "react";
import type { ProviderSettingsView } from "@zcode/services";
import { Icon } from "../components/Icon";
import { AboutPanel } from "./AboutPanel";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import {
  accountStatusLabel,
  filterProviders,
  providerKeyConfigured,
  providerKind,
  providerModelNames,
  providerModelTotal,
} from "../zcode/providers";
import { ProviderCreateForm, ProviderEditor, type ProviderFormCallbacks } from "./ProviderForms";

type SettingsSection = "providers" | "about" | "diagnostics";

const SECTION_KEY = "dcode-settings-section:v1";

const SECTIONS: Array<{ id: SettingsSection; label: string; icon: "workspace" | "info" | "alert" }> = [
  { id: "providers", label: "模型与 Provider", icon: "workspace" },
  { id: "about", label: "关于", icon: "info" },
  { id: "diagnostics", label: "诊断", icon: "alert" },
];

export interface SettingsPanelProps extends ProviderFormCallbacks {
  settings?: ProviderSettingsView;
  loading: boolean;
  error?: string;
  onRefresh: () => void;
}

export function SettingsPanel({
  settings,
  loading,
  error,
  onRefresh,
  ...callbacks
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
                API Key 只保存在本机 gitignored 数据目录；保存后模型下拉会自动刷新。
              </p>

              {error ? (
                <div className="error-banner" role="alert">
                  {error}
                </div>
              ) : null}

              {adding ? (
                <ProviderCreateForm
                  templates={templates}
                  loading={loading}
                  onClose={() => setAdding(false)}
                  onCreate={callbacks.onCreate}
                  onCreateCustom={callbacks.onCreateCustom}
                />
              ) : null}

              {loading && providers.length === 0 && !adding ? (
                <div className="settings-empty">正在加载 Provider 配置…</div>
              ) : filtered.length === 0 ? (
                <div className="settings-empty">
                  {providers.length === 0
                    ? "还没有配置 Provider。点击“添加 Provider”开始。"
                    : `没有匹配 “${query.trim()}” 的 Provider。`}
                </div>
              ) : (
                <ul className="provider-list">
                  {filtered.map((provider) => (
                    <ProviderRow
                      key={provider.providerId}
                      provider={provider}
                      revision={settings?.revision ?? 0}
                      callbacks={callbacks}
                    />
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
  revision,
  callbacks,
}: {
  provider: any;
  revision: number;
  callbacks: ProviderFormCallbacks;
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
          {kind === "template" || kind === "custom" ? (
            <ProviderEditor
              provider={provider}
              revision={revision}
              onSave={callbacks.onSave}
              onAddModel={callbacks.onAddModel}
              onSaveModel={callbacks.onSaveModel}
              onDeleteModel={callbacks.onDeleteModel}
              onSetModelEnabled={callbacks.onSetModelEnabled}
              onDeleteProvider={callbacks.onDeleteProvider}
              onTestModel={callbacks.onTestModel}
            />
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
