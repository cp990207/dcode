import { useEffect, useState, type KeyboardEvent } from "react";
import { formatDuration, formatPercent, formatRelativeTime, formatTokens } from "../lib/format";
import { useZCodeSession } from "./useZCodeSession";
import { DiffView } from "./DiffView";
import type { Row } from "../zcode/rows";
import { summarizeMcp, type McpServerItem } from "../zcode/mcp";

type View = "chat" | "trace" | "mcp";

export function App() {
  const {
    view,
    status,
    error,
    send,
    stop,
    newSession,
    openSession,
    switchModel,
    resolveInteraction,
    mcpServers,
    mcpLoading,
    mcpError,
    refreshMcp,
  } = useZCodeSession();
  const [tab, setTab] = useState<View>("chat");
  const [collapsed, setCollapsed] = useState(false);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("dcode-theme") === "dark";
    } catch {
      return false;
    }
  });

  const rows = view.rows;
  const sessions = [...(view.sessions ?? [])].sort(
    (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0),
  );
  const currentSession = sessions.find((session) => session.sessionId === view.sessionId);
  const title = view.meta?.title || currentSession?.title || "新会话";
  const model =
    view.config?.model ?? view.config?.modelSelection?.modelId ?? "未选择模型";
  const contextWindow = view.usage?.contextWindow;
  const used = contextWindow?.usedTokens ?? 0;
  const max = contextWindow?.maxTokens ?? 0;
  const output = view.usage?.cumulative?.outputTokens ?? 0;
  const turns = rows.filter((row) => row.kind === "turnHeader").length;
  const running = view.control?.phase === "running";
  const connected = status === "connected";
  const permission = view.pendingInteractions?.find(
    (interaction: any) => interaction.kind === "permission",
  );

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("dcode-theme", dark ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }, [dark]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        newSession();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [newSession]);

  useEffect(() => {
    if (tab === "mcp" && connected) void refreshMcp();
  }, [tab, connected, refreshMcp]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || !connected || sending) return;
    setDraft("");
    setSendError(undefined);
    setSending(true);
    try {
      await send(text);
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSending(false);
    }
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <div className={collapsed ? "app sidebar-collapsed" : "app"}>
      <aside className="sidebar" aria-label="会话导航">
        <div className="brand">
          <span className="brand-mark">dc</span>
          <span className="brand-name">dcode</span>
          <button
            className="icon-button"
            aria-label="收起侧边栏"
            onClick={() => setCollapsed(true)}
          >
            ⟨
          </button>
        </div>

        <button className="new-session" type="button" onClick={newSession}>
          <span>＋</span> 新建会话
          <kbd>Ctrl N</kbd>
        </button>

        <div className="sidebar-section">
          <div className="section-title">工作区</div>
          <div className="workspace-row">
            <span className="workspace-dot" />
            <span>workspace</span>
            <span className="workspace-branch">ZCode</span>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="section-title">会话</div>
          <ul className="session-list">
            {sessions.length === 0 ? (
              <li className="session active">
                <span className="session-title">{title}</span>
                <span className="session-time">
                  {connected ? "已连接" : status === "connecting" ? "连接中…" : "未连接"}
                </span>
              </li>
            ) : (
              sessions.map((session) => (
                <li
                  key={session.sessionId}
                  className={
                    session.sessionId === view.sessionId ? "session active" : "session"
                  }
                  onClick={() => openSession(session.sessionId)}
                >
                  <span className="session-title">{session.title || "新会话"}</span>
                  <span className="session-time">
                    {formatRelativeTime(session.lastActivityAt)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="sidebar-footer">
          <button className="footer-button" type="button" onClick={() => setTab("mcp")}>
            插件
          </button>
          <button className="footer-button" type="button">
            设置
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="icon-button sidebar-toggle"
            aria-label="展开侧边栏"
            onClick={() => setCollapsed(false)}
          >
            ☰
          </button>
          <div className="title-block">
            <h1>{title}</h1>
            <span className="subtitle">
              workspace · {model} ·{" "}
              <span className={`conn-state ${status}`}>
                {status === "connected" ? "已连接" : status === "connecting" ? "连接中" : "错误"}
              </span>
            </span>
          </div>
          <nav className="view-tabs" aria-label="会话视图">
            <button
              className={tab === "chat" ? "view-tab active" : "view-tab"}
              onClick={() => setTab("chat")}
            >
              对话
            </button>
            <button
              className={tab === "trace" ? "view-tab active" : "view-tab"}
              onClick={() => setTab("trace")}
            >
              轨迹
            </button>
            <button
              className={tab === "mcp" ? "view-tab active" : "view-tab"}
              onClick={() => setTab("mcp")}
            >
              MCP
            </button>
          </nav>
          <div className="topbar-actions">
            <button
              className="icon-button"
              aria-label="切换主题"
              onClick={() => setDark((value) => !value)}
            >
              {dark ? "☀" : "◐"}
            </button>
            <button className="icon-button" aria-label="更多操作">
              ⋯
            </button>
          </div>
        </header>

        {error || sendError ? (
          <div className="error-banner" role="alert">
            {sendError ?? error}
          </div>
        ) : null}

        {permission ? (
          <ApprovalPanel interaction={permission} onResolve={resolveInteraction} />
        ) : null}

        {view.plan?.items?.length ? <PlanPanel plan={view.plan} /> : null}

        {tab === "chat" ? (
          <ChatView rows={rows} />
        ) : tab === "trace" ? (
          <TraceView rows={rows} />
        ) : (
          <McpView
            items={mcpServers}
            loading={mcpLoading}
            error={mcpError}
            onRefresh={() => void refreshMcp()}
          />
        )}

        <Composer
          draft={draft}
          setDraft={setDraft}
          disabled={!connected || sending}
          running={running}
          providers={view.providers}
          config={view.config}
          model={model}
          onSwitchModel={switchModel}
          onKeyDown={onComposerKeyDown}
          onSend={() => void submit()}
          onStop={stop}
        />

        <footer className="statusbar" aria-label="会话统计">
          <span>{turns} 轮</span>
          <span>{rows.length} 行</span>
          <span>{formatTokens(output)} tok</span>
          <span>
            上下文 {max > 0 ? formatPercent(used, max) : "—"}
          </span>
          <span className="statusbar-spacer" />
          <span>
            {max > 0 ? `${formatTokens(used)} / ${formatTokens(max)}` : "无上下文数据"}
          </span>
        </footer>
      </main>
    </div>
  );
}

function ChatView({ rows }: { rows: Row[] }) {
  if (rows.length === 0) {
    return (
      <section className="conversation empty" aria-label="对话">
        <div className="empty-state">
          <div className="empty-title">探索未至之境</div>
          <p>输入一条消息，开始使用 ZCode 核心。</p>
        </div>
      </section>
    );
  }

  return (
    <section className="conversation" aria-label="对话">
      {rows.map((row) => {
        switch (row.kind) {
          case "turnHeader":
            return <TurnDivider key={`${row.kind}-${row.rowId}`} row={row} />;
          case "userInput":
            return (
              <article key={`${row.kind}-${row.rowId}`} className="message user">
                <div className="bubble">{row.text}</div>
              </article>
            );
          case "assistantText":
            return (
              <article key={`${row.kind}-${row.rowId}`} className="message assistant">
                <div className="assistant-text">
                  {row.text}
                  {row.state === "streaming" ? <span className="caret">▍</span> : null}
                </div>
                <div className="message-actions">
                  <button type="button">复制</button>
                  <button type="button">赞</button>
                  <button type="button">踩</button>
                  <button type="button">分叉</button>
                </div>
              </article>
            );
          case "toolCall":
            return <ToolCard key={`${row.kind}-${row.rowId}`} row={row} />;
          case "reasoning":
            return (
              <details key={`${row.kind}-${row.rowId}`} className="reasoning">
                <summary>思考过程</summary>
                <pre>{row.text}</pre>
              </details>
            );
          case "unreadable":
            return (
              <div key={`${row.kind}-${row.rowId}`} className="unreadable-row">
                无法解析的行：{row.sourceKind}
              </div>
            );
          default:
            return null;
        }
      })}
    </section>
  );
}

function TurnDivider({ row }: { row: Row }) {
  const label =
    row.state === "running"
      ? "工作中…"
      : row.state === "failed"
        ? "失败"
        : row.activeMs
          ? `已工作 ${formatDuration(row.activeMs)}`
          : "已完成";
  return <div className={`turn-divider ${row.state ?? ""}`}>{label}</div>;
}

function ToolCard({ row }: { row: Row }) {
  const [open, setOpen] = useState(true);
  const name = row.toolName ?? "tool";
  const status = row.status ?? "unknown";
  const args =
    row.inputText ||
    (row.input !== undefined ? JSON.stringify(row.input, null, 2) : "{}");
  const result =
    row.error?.message ??
    row.outputPreview?.text ??
    (row.output !== undefined ? JSON.stringify(row.output, null, 2) : "");
  const diff =
    row.output?.display?.kind === "file_diff" ? row.output.display : undefined;
  return (
    <article className="tool-card" aria-label={`工具调用 ${name}`}>
      <button className="tool-head" type="button" onClick={() => setOpen((value) => !value)}>
        <span className="tool-icon">⌘</span>
        <span className="tool-name">{name}</span>
        <span className="tool-args">{args}</span>
        <span className={`tool-state ${status}`}>{status}</span>
        <span className="tool-chevron">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div className="tool-body">
          {diff ? (
            <DiffView display={diff} />
          ) : result ? (
            <>
              <div className="tool-label">结果</div>
              <pre className="tool-result">{result}</pre>
            </>
          ) : (
            <div className="tool-label">运行中…</div>
          )}
        </div>
      ) : null}
    </article>
  );
}

function TraceView({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const filtered = rows.filter((row) => {
    if (!query.trim()) return true;
    const haystack = `${kindLabel(row.kind)} ${rowSummary(row)} ${rowDetail(row)}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });
  return (
    <section className="trace" aria-label="轨迹">
      <div className="trace-toolbar">
        <span>时长</span>
        <span>轮次</span>
        <span>调用</span>
        <input
          aria-label="搜索轨迹"
          placeholder="搜索轨迹"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <ol className="trace-list">
        {filtered.map((row) => (
          <li key={`${row.kind}-${row.rowId}`} className="trace-row">
            <span className={`trace-kind kind-${row.kind}`}>{kindLabel(row.kind)}</span>
            <span className="trace-label">{rowSummary(row)}</span>
            <span className="trace-detail">{rowDetail(row)}</span>
          </li>
        ))}
        {filtered.length === 0 ? <li className="trace-row">没有匹配的轨迹事件</li> : null}
      </ol>
    </section>
  );
}

function kindLabel(kind: string): string {
  const labels: Record<string, string> = {
    turnHeader: "轮次",
    userInput: "用户",
    assistantText: "助手",
    reasoning: "思考",
    toolCall: "工具",
    subagent: "子代理",
    hookInvocation: "Hook",
    timelineMarker: "标记",
    unreadable: "未知",
  };
  return labels[kind] ?? kind;
}

function rowSummary(row: Row): string {
  switch (row.kind) {
    case "userInput":
    case "assistantText":
    case "reasoning":
      return String(row.text ?? "").slice(0, 160);
    case "toolCall":
      return `${row.toolName ?? "tool"} ${row.inputText ?? ""}`.slice(0, 160);
    case "turnHeader":
      return `turn ${row.rowId} · ${row.state ?? ""}`;
    default:
      return String(row.rowId);
  }
}

function rowDetail(row: Row): string {
  if (row.kind === "toolCall") return String(row.status ?? "");
  if (row.kind === "turnHeader" && row.activeMs) return formatDuration(row.activeMs);
  if (row.kind === "assistantText") return String(row.state ?? "");
  return "";
}

function ApprovalPanel({
  interaction,
  onResolve,
}: {
  interaction: any;
  onResolve: (interactionId: string, optionId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string>();
  const payload = interaction.payload ?? {};
  const options = payload.options ?? [];
  const choose = async (optionId: string) => {
    setBusy(optionId);
    try {
      await onResolve(interaction.interactionId, optionId);
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <section className="approval" aria-label="权限审批">
      <div className="approval-head">
        <span className="approval-badge">需要确认</span>
        <span className="approval-tool">{payload.toolName ?? "tool"}</span>
      </div>
      <div className="approval-summary">
        {payload.summary ?? "Agent 请求执行一个操作，请确认是否允许。"}
      </div>
      <div className="approval-options">
        {options.map((option: any) => (
          <button
            key={option.optionId}
            className={`approval-option ${option.kind ?? ""}`}
            disabled={Boolean(busy)}
            onClick={() => void choose(option.optionId)}
          >
            {busy === option.optionId ? "处理中…" : option.label}
          </button>
        ))}
        {options.length === 0 ? <span className="approval-summary">没有可用的审批选项。</span> : null}
      </div>
    </section>
  );
}

function PlanPanel({ plan }: { plan: any }) {
  const items = plan?.items ?? [];
  const completed = items.filter((item: any) => item.status === "completed").length;
  return (
    <section className="plan-panel" aria-label="计划">
      <div className="plan-head">
        <span className="plan-title">计划</span>
        <span className="plan-progress">
          {completed}/{items.length}
        </span>
      </div>
      <ol className="plan-list">
        {items.map((item: any) => (
          <li key={item.id} className={`plan-item ${item.status}`}>
            <span className="plan-dot" />
            <span>{item.content}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function mcpStatusLabel(status: string): string {
  switch (status) {
    case "connected":
      return "已连接";
    case "connecting":
      return "连接中";
    case "pending":
      return "等待";
    case "failed":
      return "失败";
    case "disconnected":
      return "未连接";
    default:
      return status;
  }
}

function McpView({
  items,
  loading,
  error,
  onRefresh,
}: {
  items: McpServerItem[];
  loading: boolean;
  error?: string;
  onRefresh: () => void;
}) {
  const summary = summarizeMcp(items);
  return (
    <section className="mcp-view" aria-label="MCP 服务器">
      <div className="mcp-toolbar">
        <span className="mcp-title">MCP 服务器</span>
        <span className="mcp-summary">
          {summary.total} 个 · {summary.connected} 已连接 · {summary.tools} 个工具
        </span>
        <button className="mcp-refresh" type="button" onClick={onRefresh} disabled={loading}>
          {loading ? "连接中…" : "刷新"}
        </button>
      </div>

      {error ? (
        <div className="error-banner" role="alert">
          {error}
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="mcp-empty">正在连接 MCP 服务器…</div>
      ) : items.length === 0 ? (
        <div className="mcp-empty">未发现 MCP 服务器。</div>
      ) : (
        <ul className="mcp-list">
          {items.map((item) => {
            const updated = Date.parse(item.updatedAt ?? "");
            return (
              <li key={item.name} className={`mcp-item ${item.status}`}>
                <span className="mcp-dot" />
                <div className="mcp-main">
                  <div className="mcp-name-row">
                    <span className="mcp-name">{item.label}</span>
                    <span className="mcp-raw">{item.name}</span>
                  </div>
                  <div className="mcp-meta">
                    {item.transport} · {item.toolCount} 个工具
                    {item.protocolEra ? ` · ${item.protocolEra}` : ""}
                    {Number.isFinite(updated) ? ` · ${formatRelativeTime(updated)}` : ""}
                  </div>
                  {item.error ? <div className="mcp-error">{item.error}</div> : null}
                </div>
                <span className={`mcp-status ${item.status}`}>
                  {mcpStatusLabel(item.status)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Composer({
  draft,
  setDraft,
  disabled,
  running,
  providers,
  config,
  model,
  onSwitchModel,
  onKeyDown,
  onSend,
  onStop,
}: {
  draft: string;
  setDraft: (value: string) => void;
  disabled: boolean;
  running: boolean;
  providers: any[];
  config: any;
  model: string;
  onSwitchModel: (providerId: string, modelId: string) => Promise<void>;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStop: () => void;
}) {
  return (
    <section className="composer" aria-label="输入区">
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="发消息或创建任务，/ 调用指令，@ 文件或对话"
        rows={2}
      />
      <div className="composer-actions">
        <button className="composer-button" type="button">
          ＋
        </button>
        <span className="access-mode">工作区内修改</span>
        <span className="composer-spacer" />
        {providers.length > 0 ? (
          <select
            className="model-select"
            aria-label="选择模型"
            value={`${config?.modelSelection?.providerId ?? config?.provider ?? ""}/${
              config?.modelSelection?.modelId ?? config?.model ?? ""
            }`}
            onChange={(event) => {
              const [providerId, modelId] = event.target.value.split("/");
              if (providerId && modelId) {
                void onSwitchModel(providerId, modelId).catch(() => undefined);
              }
            }}
          >
            <option value="">选择模型</option>
            {providers.map((provider: any) => (
              <optgroup
                key={provider.providerId}
                label={provider.providerName ?? provider.providerId}
              >
                {(provider.models ?? []).map((item: any) => (
                  <option
                    key={`${provider.providerId}/${item.modelId}`}
                    value={`${provider.providerId}/${item.modelId}`}
                  >
                    {item.modelId}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : (
          <span className="model-pill">{model}</span>
        )}
        {running ? (
          <button className="send-button stop" type="button" aria-label="停止" onClick={onStop}>
            ■
          </button>
        ) : (
          <button
            className="send-button"
            type="button"
            disabled={disabled || draft.trim().length === 0}
            aria-label="发送消息"
            onClick={onSend}
          >
            ↑
          </button>
        )}
      </div>
    </section>
  );
}
