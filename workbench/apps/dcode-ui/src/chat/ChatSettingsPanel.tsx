import { useEffect, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Icon } from "../components/Icon";
import { SecretInput } from "../components/SecretInput";
import { WEB_MODE_LABELS, searchServiceLabel } from "./chatFormat";
import type {
  SearchServiceId,
  SearchSettingsUpdate,
  SearchSettingsView,
  SearchTestResult,
  WebMode,
} from "./types";

export function ChatSettingsPanel({
  settings,
  loading = false,
  error,
  onUpdate,
  onSaveCredential,
  onDeleteCredential,
  onTest,
  onRefresh,
}: {
  settings?: SearchSettingsView;
  loading?: boolean;
  error?: string;
  onUpdate: (update: SearchSettingsUpdate) => Promise<SearchSettingsView>;
  onSaveCredential: (service: SearchServiceId, apiKey: string) => Promise<SearchSettingsView>;
  onDeleteCredential: (service: SearchServiceId) => Promise<SearchSettingsView>;
  onTest: () => Promise<SearchTestResult>;
  onRefresh: () => Promise<void>;
}) {
  const [service, setService] = useState<SearchServiceId>(settings?.service ?? "deepseek");
  const [apiKey, setApiKey] = useState("");
  const [defaultWebMode, setDefaultWebMode] = useState<WebMode>(settings?.defaultWebMode ?? "auto");
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState<SearchTestResult>();
  const [actionError, setActionError] = useState<string>();
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setService(settings?.service ?? "deepseek");
    setApiKey("");
    setTestResult(undefined);
  }, [settings?.service]);

  useEffect(() => {
    if (settings) setDefaultWebMode(settings.defaultWebMode);
  }, [settings?.defaultWebMode]);

  const configured = Boolean(settings?.configured?.[service]);
  const standalone = Boolean(settings?.standalone?.[service]);
  const confirmBeforeSearch = Boolean(settings?.confirmBeforeSearch);
  const status = !configured
    ? "尚未配置搜索 API Key"
    : confirmBeforeSearch
      ? standalone
        ? "独立 Key 已保存，每次搜索前会请你确认检索词"
        : "搜索凭据已配置，每次搜索前会请你确认检索词"
      : standalone
        ? "独立 Key 已加密保存，模型可按需自动调用网页搜索"
        : "搜索凭据已就绪，模型可按需自动调用网页搜索";

  const update = async (patch: SearchSettingsUpdate) => {
    setBusy(true);
    setActionError(undefined);
    setTestResult(undefined);
    try {
      return await onUpdate(patch);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const value = apiKey.trim();
    if (!value) return;
    setBusy(true);
    setActionError(undefined);
    setTestResult(undefined);
    try {
      await onSaveCredential(service, value);
      setApiKey("");
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setActionError(undefined);
    setTestResult(undefined);
    try {
      await onDeleteCredential(service);
      setApiKey("");
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setActionError(undefined);
    setTestResult(undefined);
    try {
      setTestResult(await onTest());
    } catch (cause) {
      setTestResult({ success: false, message: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="chat-settings-panel" aria-labelledby="chat-settings-title">
      <div className="chat-settings-head">
        <div>
          <h2 id="chat-settings-title">对话 · 网页搜索</h2>
          <p>「联网 · 自动」由当前对话模型按需决定是否搜索、自动生成检索词；不需要搜索时不会发起检索。</p>
        </div>
        <button type="button" className="icon-button" aria-label="刷新搜索配置" onClick={() => void onRefresh()} disabled={busy}>
          <Icon name="refresh" />
        </button>
      </div>
      <div className="chat-settings-grid">
        <label className="chat-settings-field">
          <span>搜索服务</span>
          <select
            value={service}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.value as SearchServiceId;
              setService(next);
              setApiKey("");
              void update({ service: next });
            }}
          >
            <option value="deepseek">DeepSeek Search API（默认）</option>
            <option value="zhipu">智谱网络搜索（显式选择）</option>
          </select>
        </label>
        <label className="chat-settings-field">
          <span>默认联网模式</span>
          <select
            value={defaultWebMode}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.value as WebMode;
              setDefaultWebMode(next);
              void update({ defaultWebMode: next });
            }}
          >
            {(["auto", "always", "off"] as const).map((mode) => (
              <option key={mode} value={mode}>{WEB_MODE_LABELS[mode]}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="chat-settings-field chat-settings-key-field">
        <span>独立搜索 API Key</span>
        <SecretInput
          value={apiKey}
          onChange={setApiKey}
          placeholder={`粘贴 ${searchServiceLabel(service)} 专用 Key`}
          disabled={busy || loading}
          ariaLabel="独立搜索 API Key"
        />
        <small>Key 只发送到该服务的固定官方端点，不用于对话模型，也不影响 Code Provider。</small>
      </label>
      <div className="chat-settings-confirm-option">
        <label>
          <input
            type="checkbox"
            aria-label="每次搜索前让我确认检索词"
            checked={confirmBeforeSearch}
            disabled={busy || loading}
            onChange={(event) => void update({ confirmBeforeSearch: event.target.checked })}
          />
          <span>每次搜索前让我确认检索词</span>
        </label>
        <small>
          默认关闭：选择「联网 · 自动」并保存 Key 后，模型判断需要搜索时会直接执行。开启后可编辑每次的检索词。
        </small>
      </div>
      <p className="chat-settings-model-note">
        提示：模型自主判断依赖当前对话模型的工具调用能力。「始终」档为固定每轮检索；「关闭」档不提供搜索工具。DeepSeek Search API 按成功检索次数计费，只有实际发起搜索时才会计费。
      </p>
      <div className="chat-settings-status" role="status">
        <span className={`chat-settings-status-dot${configured ? " configured" : ""}`} aria-hidden="true" />
        <div>
          <strong>{status}</strong>
          <p>
            {standalone
              ? "独立 Key 已加密保存，仅用于当前搜索服务。"
              : configured
                ? "当前沿用 Code Provider 中的同厂商凭据；可填写独立 Key 替换。"
                : "填写专用搜索 Key，不影响 Code 模型 Provider。"}
            {" "}服务：{searchServiceLabel(service)}
          </p>
        </div>
      </div>
      {service === "zhipu" ? (
        <p className="chat-settings-warning">
          智谱网络搜索的价格与配额尚未核实，不会作为默认服务。请确认账号权限与计费后再使用。
        </p>
      ) : null}
      {error || actionError ? <div className="chat-inline-error" role="alert">{error ?? actionError}</div> : null}
      {testResult ? (
        <div className={`chat-settings-test-result${testResult.success ? " success" : " error"}`} role="status">
          <Icon name={testResult.success ? "check" : "alert"} size={14} />
          <span>
            {testResult.message}
            {testResult.resultCount !== undefined ? ` · ${testResult.resultCount} 个结果` : ""}
            {testResult.latencyMs !== undefined ? ` · ${testResult.latencyMs}ms` : ""}
          </span>
        </div>
      ) : null}
      <div className="chat-settings-actions">
        <button type="button" className="button primary" onClick={() => void save()} disabled={busy || loading || !apiKey.trim()}>
          保存 Key
        </button>
        <button type="button" className="button" onClick={() => void test()} disabled={busy || loading || !configured}>
          测试连接
        </button>
        <button type="button" className="button" onClick={() => setConfirmClear(true)} disabled={busy || !configured}>
          {standalone ? "清除 Key" : "清除关联"}
        </button>
        <span>测试连接会立即调用一次真实搜索接口；平时自动档只在模型决定搜索时调用。</span>
      </div>
      {confirmClear ? (
        <ConfirmDialog
          title="清除当前服务的搜索凭据？"
          description="这会删除独立 Key 或旧版 Provider 关联，并清除记住的授权；不会删除 Code Provider 中的 Key。"
          confirmLabel="清除凭据"
          danger
          busy={busy}
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            setConfirmClear(false);
            void remove();
          }}
        />
      ) : null}
    </section>
  );
}
