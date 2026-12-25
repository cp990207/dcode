import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { ProviderSettingsView } from "@zcode/services";
import { Icon } from "../components/Icon";
import { AboutPanel } from "./AboutPanel";
import { DESKTOP_COMMANDS, filterCommands } from "./commands";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import {
  filterProviders,
  providerKeyConfigured,
  providerKind,
  providerModelNames,
  providerModelTotal,
  providerTemplateLabel,
  visibleProviders,
} from "../zcode/providers";
import { ProviderCreateForm, ProviderEditor, type ProviderFormCallbacks } from "./ProviderForms";
import { uiStorage } from "../zcode/storage";

export type SettingsSection = "providers" | "chat" | "commands" | "about" | "diagnostics";

const SECTION_KEY = "dcode-settings-section:v1";

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: "workspace" | "chat" | "info" | "alert";
}> = [
  { id: "providers", label: "模型", icon: "workspace" },
  { id: "chat", label: "对话", icon: "chat" },
  { id: "commands", label: "全部命令", icon: "workspace" },
  { id: "about", label: "关于", icon: "info" },
  { id: "diagnostics", label: "诊断", icon: "alert" },
];

const unavailableModelTest: ProviderFormCallbacks["onTestModel"] = async () => ({
  success: false,
  message: "当前环境未提供模型连接测试，请进入对话模式后重试。",
});

export interface SettingsPanelProps extends Omit<ProviderFormCallbacks, "onTestModel"> {
  settings?: ProviderSettingsView;
  loading: boolean;
  error?: string;
  onRefresh: () => void;
  onRunCommand: (id: string) => void;
  onTestModel?: ProviderFormCallbacks["onTestModel"];
  chatSettings?: ReactNode;
  requestedCommandSection?: { nonce: number };
  requestedSettingsSection?: { nonce: number; section: SettingsSection };
}

export function SettingsPanel({
  settings,
  loading,
  error,
  onRefresh,
  onRunCommand,
  requestedCommandSection,
  requestedSettingsSection,
  chatSettings,
  ...callbacks
}: SettingsPanelProps) {
  const providerCallbacks: ProviderFormCallbacks = {
    ...callbacks,
    onTestModel: callbacks.onTestModel ?? unavailableModelTest,
  };
  const [section, setSection] = useState<SettingsSection>(() => {
    try {
      const stored = uiStorage.getItem(SECTION_KEY);
      return SECTIONS.some((item) => item.id === stored)
        ? (stored as SettingsSection)
        : "providers";
    } catch {
      return "providers";
    }
  });
  const [query, setQuery] = useState("");
  const [commandQuery, setCommandQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [openProviderId, setOpenProviderId] = useState<string>();
  const [savedNotice, setSavedNotice] = useState<string>();
  const providers = useMemo(
    () => visibleProviders(settings?.providers ?? []),
    [settings?.providers],
  );
  const templates = settings?.providerTemplates ?? [];
  const templateNames = useMemo(
    () =>
      new Map(
        templates.map((template) => [String(template.templateId), providerTemplateLabel(template)]),
      ),
    [templates],
  );
  const configured = providers.filter((provider) => providerKeyConfigured(provider)).length;
  const modelTotal = providers.reduce((total, provider) => total + providerModelTotal(provider), 0);
  const filtered = useMemo(() => filterProviders(providers, query), [providers, query]);
  const filteredCommands = useMemo(
    () => filterCommands(DESKTOP_COMMANDS, commandQuery),
    [commandQuery],
  );
  const requestedCommandNonce = requestedCommandSection?.nonce;
  const requestedSettingsNonce = requestedSettingsSection?.nonce;
  const requestedSettingsSectionId = requestedSettingsSection?.section;

  useEffect(() => {
    if (requestedSettingsNonce === undefined || !requestedSettingsSectionId) return;
    setSection(requestedSettingsSectionId);
    if (requestedSettingsSectionId === "commands") setCommandQuery("");
  }, [requestedSettingsNonce, requestedSettingsSectionId]);

  useEffect(() => {
    if (requestedCommandNonce === undefined) return;
    setSection("commands");
    setCommandQuery("");
  }, [requestedCommandNonce]);

  useEffect(() => {
    try {
      uiStorage.setItem(SECTION_KEY, section);
    } catch {
      /* 设置分区记忆不是关键路径。 */
    }
  }, [section]);

  useEffect(() => {
    if (!openProviderId) return;
    if (providers.some((provider) => provider.providerId === openProviderId)) return;
    setOpenProviderId(undefined);
  }, [openProviderId, providers]);

  const wrapCreate = async (input: Parameters<ProviderFormCallbacks["onCreate"]>[0]) => {
    const result = await providerCallbacks.onCreate(input);
    setSavedNotice(`已添加 ${input.providerName ?? "Provider"}。`);
    // 套餐新模型要写进刚建好的 Provider，因此 providerId 必须回到表单。
    return result;
  };
  const wrapCreateCustom = async (
    input: Parameters<ProviderFormCallbacks["onCreateCustom"]>[0],
  ) => {
    const result = await providerCallbacks.onCreateCustom(input);
    if (result.modelErrors.length === 0) {
      setSavedNotice(`已添加 ${input.providerName ?? "自定义 Provider"}。`);
    }
    return result;
  };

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
                  <h2>模型</h2>
                  <p>
                    {providers.length} 个 Provider · {modelTotal} 个模型 · {configured} 个 Key
                    已配置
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
                    onClick={() => {
                      const next = !adding;
                      setAdding(next);
                      if (next) setOpenProviderId(undefined);
                      setSavedNotice(undefined);
                    }}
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
                在这里管理你自己添加的 Provider。ZCode 账户与内置 Provider 不在此列表。 API Key
                只保存在本机 gitignored 数据目录；保存后模型下拉会自动刷新。
              </p>
              {!callbacks.onTestModel ? (
                <p className="settings-hint">
                  模型连接测试不可用：当前环境未提供对话测试服务。
                </p>
              ) : null}

              {savedNotice ? (
                <div className="settings-saved" role="status">
                  <Icon name="check" size={14} />
                  <span>{savedNotice}</span>
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => setSavedNotice(undefined)}
                  >
                    关闭
                  </button>
                </div>
              ) : null}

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
                  onCreate={wrapCreate}
                  onCreateCustom={wrapCreateCustom}
                  onAddModel={providerCallbacks.onAddModel}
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
                      templateName={templateNames.get(String(provider.templateId))}
                      open={openProviderId === provider.providerId}
                      onToggle={() => {
                        setAdding(false);
                        setSavedNotice(undefined);
                        setOpenProviderId((current) =>
                          current === provider.providerId ? undefined : provider.providerId,
                        );
                      }}
                      callbacks={providerCallbacks}
                    />
                  ))}
                </ul>
              )}
            </>
          ) : section === "chat" ? (
            <>
              <div className="settings-section-head">
                <div>
                  <h2>对话</h2>
                  <p>独立对话的模型与网页搜索设置，不依赖 Code 工作区。</p>
                </div>
              </div>
              <div className="settings-chat-settings">
                {chatSettings ?? (
                  <div className="settings-empty">对话设置尚未接入。</div>
                )}
              </div>
            </>
          ) : section === "commands" ? (
            <>
              <div className="settings-section-head">
                <div>
                  <h2>全部命令</h2>
                  <p>原文件、编辑、视图与帮助操作集中在这里。</p>
                </div>
                <label className="settings-search">
                  <Icon name="search" size={14} />
                  <input
                    value={commandQuery}
                    onChange={(event) => setCommandQuery(event.target.value)}
                    placeholder="搜索命令"
                    aria-label="搜索命令"
                  />
                </label>
              </div>
              {filteredCommands.length === 0 ? (
                <div className="settings-empty">没有匹配的命令。</div>
              ) : (
                <ul className="settings-command-list">
                  {filteredCommands.map((command) => {
                    const available = command.available !== false;
                    return (
                      <li
                        key={command.id}
                        className={`settings-command-item${available ? "" : " unavailable"}`}
                        data-command-id={command.id}
                      >
                        <button
                          type="button"
                          className="settings-command-action"
                          aria-label={command.label}
                          disabled={!available}
                          onClick={() => {
                            if (available) onRunCommand(command.id);
                          }}
                        >
                          <span className="settings-command-label">{command.label}</span>
                          <span className="settings-command-group">{command.group}</span>
                          {command.hint ? <kbd>{command.hint}</kbd> : null}
                        </button>
                        {!available && command.unavailableReason ? (
                          <p className="settings-command-reason">{command.unavailableReason}</p>
                        ) : null}
                      </li>
                    );
                  })}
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

function providerKindLabel(provider: any, templateName?: string): string {
  const kind = providerKind(provider);
  if (kind === "template") {
    return `模板 · ${templateName ?? provider.templateId}`;
  }
  if (kind === "custom") return "自定义";
  return "内置";
}

function ProviderRow({
  provider,
  revision,
  templateName,
  open,
  onToggle,
  callbacks: providerCallbacks,
}: {
  provider: any;
  revision: number;
  templateName?: string;
  open: boolean;
  onToggle: () => void;
  callbacks: ProviderFormCallbacks;
}) {
  const kind = providerKind(provider);
  const keyed = providerKeyConfigured(provider);
  const models = providerModelNames(provider);
  const total = providerModelTotal(provider);
  const executable = provider.executable !== false;
  const tone = !executable || total === 0 ? "error" : keyed ? "ok" : "warn";
  const badge = !executable
    ? "不可执行"
    : total === 0
      ? "无模型"
      : keyed
        ? "Key 已配置"
        : "Key 未配置";
  return (
    <li className={`provider-item${open ? " open" : ""}`}>
      <button type="button" className="provider-summary" aria-expanded={open} onClick={onToggle}>
        <span className={`provider-dot ${tone}`} aria-hidden="true" />
        <span className="provider-main">
          <span className="provider-name">{provider.providerName}</span>
          <span className="provider-meta">
            {providerKindLabel(provider, templateName)} · {total} 个模型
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
              onSave={providerCallbacks.onSave}
              onAddModel={providerCallbacks.onAddModel}
              onSaveModel={providerCallbacks.onSaveModel}
              onDeleteModel={providerCallbacks.onDeleteModel}
              onSetModelEnabled={providerCallbacks.onSetModelEnabled}
              onDeleteProvider={providerCallbacks.onDeleteProvider}
              onTestModel={providerCallbacks.onTestModel}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
