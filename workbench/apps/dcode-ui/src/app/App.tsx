import { useState } from "react";
import { formatDuration, formatPercent, formatTokens } from "../lib/format";

type View = "chat" | "trace";

const sessions = [
  { id: "s1", title: "S1 spike: reply with a short greeting.", time: "刚刚", active: true },
  { id: "s2", title: "梳理 ZCode V4 事件流", time: "3 分钟前", active: false },
];

const sample = {
  user: "请读取 README.md 并总结",
  assistant: "我已经读取 README.md：这是 dcode 的测试工作区，用于验证 ZCode 核心与 DSH 风格 UI。",
  tool: {
    name: "read",
    args: '{"file_path":"README.md"}',
    result: "# ZCode spike workspace\\nSmall workspace used by dcode Phase 0/1 verification.",
    state: "success" as const,
    durationMs: 42,
  },
  usage: { used: 64, max: 200_000, output: 61, steps: 3, turns: 1 },
};

export function App() {
  const [view, setView] = useState<View>("chat");
  const [collapsed, setCollapsed] = useState(false);
  const [draft, setDraft] = useState("");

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

        <button className="new-session" type="button">
          <span>＋</span> 新建会话
          <kbd>Ctrl N</kbd>
        </button>

        <div className="sidebar-section">
          <div className="section-title">工作区</div>
          <div className="workspace-row">
            <span className="workspace-dot" />
            <span>workspace</span>
            <span className="workspace-branch">phase/1-mvp</span>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="section-title">
            会话
            <button className="icon-button" aria-label="搜索会话">
              ⌕
            </button>
          </div>
          <ul className="session-list">
            {sessions.map((session) => (
              <li key={session.id} className={session.active ? "session active" : "session"}>
                <span className="session-title">{session.title}</span>
                <span className="session-time">{session.time}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="sidebar-footer">
          <button className="footer-button" type="button">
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
            <h1>S1 spike: reply with a short greeting.</h1>
            <span className="subtitle">workspace · mock-model</span>
          </div>
          <nav className="view-tabs" aria-label="会话视图">
            <button
              className={view === "chat" ? "view-tab active" : "view-tab"}
              onClick={() => setView("chat")}
            >
              对话
            </button>
            <button
              className={view === "trace" ? "view-tab active" : "view-tab"}
              onClick={() => setView("trace")}
            >
              轨迹
            </button>
          </nav>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="更多操作">
              ⋯
            </button>
          </div>
        </header>

        {view === "chat" ? <ChatView /> : <TraceView />}

        <Composer draft={draft} setDraft={setDraft} />

        <footer className="statusbar" aria-label="会话统计">
          <span>{sample.usage.turns} 轮</span>
          <span>{sample.usage.steps} 步</span>
          <span>{formatTokens(sample.usage.output)} tok</span>
          <span>上下文 {formatPercent(sample.usage.used, sample.usage.max)}</span>
          <span className="statusbar-spacer" />
          <span>
            {formatTokens(sample.usage.used)} / {formatTokens(sample.usage.max)}
          </span>
        </footer>
      </main>
    </div>
  );
}

function ChatView() {
  return (
    <section className="conversation" aria-label="对话">
      <div className="turn-divider">已工作 {formatDuration(1200)}</div>

      <article className="message user">
        <div className="bubble">{sample.user}</div>
      </article>

      <article className="message assistant">
        <div className="assistant-text">{sample.assistant}</div>
        <div className="message-actions">
          <button type="button">复制</button>
          <button type="button">赞</button>
          <button type="button">踩</button>
          <button type="button">分叉</button>
        </div>
      </article>

      <ToolCard />
    </section>
  );
}

function ToolCard() {
  const [open, setOpen] = useState(true);
  return (
    <article className="tool-card" aria-label="工具调用 read">
      <button className="tool-head" type="button" onClick={() => setOpen((value) => !value)}>
        <span className="tool-icon">⌘</span>
        <span className="tool-name">{sample.tool.name}</span>
        <span className="tool-args">{sample.tool.args}</span>
        <span className={`tool-state ${sample.tool.state}`}>{sample.tool.state}</span>
        <span className="tool-duration">{formatDuration(sample.tool.durationMs)}</span>
        <span className="tool-chevron">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <div className="tool-body">
          <div className="tool-label">结果</div>
          <pre className="tool-result">{sample.tool.result}</pre>
        </div>
      ) : null}
    </article>
  );
}

function TraceView() {
  const rows = [
    { kind: "系统", label: "初始系统提示词", detail: "system prompt" },
    { kind: "用户", label: sample.user, detail: "第 1 轮" },
    { kind: "助手", label: sample.assistant, detail: "请求 #1" },
    {
      kind: "工具",
      label: `${sample.tool.name} ${sample.tool.args}`,
      detail: sample.tool.state,
    },
  ];
  return (
    <section className="trace" aria-label="轨迹">
      <div className="trace-toolbar">
        <span>时长</span>
        <span>轮次</span>
        <span>调用</span>
        <input aria-label="搜索轨迹" placeholder="搜索轨迹" />
      </div>
      <ol className="trace-list">
        {rows.map((row, index) => (
          <li key={`${row.kind}-${index}`} className="trace-row">
            <span className={`trace-kind kind-${row.kind}`}>{row.kind}</span>
            <span className="trace-label">{row.label}</span>
            <span className="trace-detail">{row.detail}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Composer({ draft, setDraft }: { draft: string; setDraft: (value: string) => void }) {
  const disabled = draft.trim().length === 0;
  return (
    <section className="composer" aria-label="输入区">
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="发消息或创建任务，/ 调用指令，@ 文件或对话"
        rows={2}
      />
      <div className="composer-actions">
        <button className="composer-button" type="button">
          ＋
        </button>
        <span className="access-mode">工作区内修改</span>
        <span className="composer-spacer" />
        <span className="model-pill">mock-model</span>
        <button className="send-button" type="button" disabled={disabled} aria-label="发送消息">
          ↑
        </button>
      </div>
    </section>
  );
}
