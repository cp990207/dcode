import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Icon } from "../components/Icon";
import { usePopoverPosition } from "../components/usePopoverPosition";
import type { ContextInfo } from "../zcode/context";
import {
  contextCompositionParts,
  insightDeltaSteps,
  type SessionInsights,
} from "../zcode/sessionInsights";
import type { SubagentListItem } from "../zcode/subagents";
import { ContextDeltaChart } from "./ContextDeltaChart";
import { ContextUsageSummary } from "./ContextUsageSummary";
import { SubagentList } from "./SubagentList";

export interface SessionInsightsPopoverProps {
  info: ContextInfo;
  insights?: SessionInsights;
  insightsLoading: boolean;
  insightsError?: string;
  subagents: readonly SubagentListItem[];
  workspaceLabel: string;
  workspacePath: string;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onOpenTimeline: () => void;
  onOpenSubagent: (childSessionId: string) => void;
  onRetry: () => void;
  focusSection?: "environment" | "context" | "subagents";
  inline?: boolean;
  /** Fixed clock for deterministic elapsed-time fixtures. */
  now?: number;
}

type SectionKey = "environment" | "context" | "subagents";

interface PanelSectionProps {
  sectionKey: SectionKey;
  title: string;
  titleId: string;
  bodyId: string;
  count?: number;
  collapsed: boolean;
  onToggle: () => void;
  sectionRef: (element: HTMLElement | null) => void;
  children: ReactNode;
}

function PanelSection({
  sectionKey,
  title,
  titleId,
  bodyId,
  count,
  collapsed,
  onToggle,
  sectionRef,
  children,
}: PanelSectionProps) {
  return (
    <section
      ref={sectionRef}
      className={`si-section insights-${
        sectionKey === "subagents" ? "subagents" : sectionKey
      }`}
      data-si-section={sectionKey}
      data-si-collapsed={collapsed ? "" : undefined}
      aria-labelledby={titleId}
    >
      <div className="si-section-head">
        <h2 className="si-section-heading">
          <button
            type="button"
            className="si-section-toggle"
            data-si-section-toggle=""
            data-insights-section={sectionKey}
            id={titleId}
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={onToggle}
          >
            <span className="si-section-title">{title}</span>
          </button>
        </h2>
        {count !== undefined ? (
          <span className="si-section-badge" aria-label={`${count} 个子 Agent`}>
            <span aria-hidden="true">{count}</span>
          </span>
        ) : null}
        <span className="si-section-fold" aria-hidden="true">
          <Icon name="chevron-down" size={14} />
        </span>
      </div>
      <div id={bodyId} className="si-section-body" hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}

function formatPanelTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value < 1_000) return String(Math.round(value));
  if (value < 1_000_000) return `${Math.round((value / 1_000) * 10) / 10}k`;
  return `${Math.round((value / 1_000_000) * 10) / 10}M`;
}

function workspaceParent(path: string, label: string): string {
  const trimmed = path.replace(/[/\\]+$/, "");
  if (!trimmed) return path;
  const parts = trimmed.split(/[/\\]/);
  if (parts.length <= 1) return "";
  const name = parts[parts.length - 1];
  if (label && name.toLowerCase() === label.toLowerCase()) parts.pop();
  const parent = parts.join(/[/\\]/.test(trimmed) ? (trimmed.includes("\\") ? "\\" : "/") : "");
  if (/^[A-Za-z]:$/.test(parent)) return `${parent}\\`;
  return parent || path;
}

/** DSH-style Session Panel overlay for environment, context and subagents. */
export function SessionInsightsPopover({
  info,
  insights,
  insightsLoading,
  insightsError,
  subagents,
  workspaceLabel,
  workspacePath,
  anchorRef,
  onClose,
  onOpenTimeline,
  onOpenSubagent,
  onRetry,
  focusSection,
  inline = false,
  now,
}: SessionInsightsPopoverProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Partial<Record<SectionKey, HTMLElement | null>>>({});
  const baseId = useId();
  const position = usePopoverPosition(anchorRef, 360, "right", 8);
  const [collapsed, setCollapsed] = useState<Record<SectionKey, boolean>>({
    environment: false,
    context: false,
    subagents: false,
  });
  const [contextFolded, setContextFolded] = useState(false);
  const parts = useMemo(
    () => contextCompositionParts(info, insights?.composition, insights),
    [info, insights],
  );
  const steps = useMemo(() => insightDeltaSteps(insights?.requests ?? []), [insights]);
  const hasContextData = info.used > 0 || (insights?.requests.length ?? 0) > 0;
  const percent = info.max > 0
    ? Math.min(100, Math.max(0, (info.used / info.max) * 100))
    : 0;
  const compositionLabel = parts
    .filter((part) => part.tokens > 0)
    .map((part) => `${part.label} ${formatPanelTokens(part.tokens)}`)
    .join("、");

  useEffect(() => {
    if (inline) return;
    if (focusSection) {
      setCollapsed((current) => ({ ...current, [focusSection]: false }));
      const frame = window.requestAnimationFrame(() => {
        const section = sectionRefs.current[focusSection];
        const target = section?.querySelector<HTMLButtonElement>("[data-si-section-toggle]") ?? section;
        target?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }
    rootRef.current?.focus({ preventScroll: true });
  }, [focusSection, inline]);

  useEffect(() => {
    if (inline) return;
    let composing = false;
    const onCompositionStart = () => { composing = true; };
    const onCompositionEnd = () => { composing = false; };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape"
        || event.defaultPrevented
        || event.isComposing
        || composing
      ) return;
      const focusWasInside = rootRef.current?.contains(document.activeElement) === true;
      event.preventDefault();
      onClose();
      if (focusWasInside) anchorRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("compositionstart", onCompositionStart);
    document.addEventListener("compositionend", onCompositionEnd);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("compositionstart", onCompositionStart);
      document.removeEventListener("compositionend", onCompositionEnd);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [anchorRef, inline, onClose]);

  const toggleSection = (key: SectionKey) => {
    setCollapsed((current) => ({ ...current, [key]: !current[key] }));
  };
  const sectionProps = (key: SectionKey, title: string, count?: number): PanelSectionProps => ({
    sectionKey: key,
    title,
    titleId: `${baseId}-${key}-title`,
    bodyId: `${baseId}-${key}-body`,
    count,
    collapsed: collapsed[key],
    onToggle: () => toggleSection(key),
    sectionRef: (element) => { sectionRefs.current[key] = element; },
    children: null,
  });
  const stat = (label: string, value: number | string) => (
    <span className="si-context-stat insights-stat">
      <b>{value}</b> {label}
    </span>
  );

  return (
    <div
      ref={rootRef}
      className={
        inline
          ? "si-popover si-popover-inline session-insights-popover"
          : "si-popover session-insights-popover"
      }
      style={inline ? undefined : position}
      role="dialog"
      aria-label="会话面板"
      data-session-insights-popover={inline ? "inline" : "overlay"}
      tabIndex={-1}
    >
      <PanelSection {...sectionProps("environment", "环境")}>
        <div className="si-project-row" data-session-panel-project="">
          <span className="si-project-icon" aria-hidden="true">
            <Icon name="folder" size={16} />
          </span>
          <span className="si-project-content">
            <span
              className="si-project-path"
              tabIndex={0}
              aria-label={`工作区 ${workspaceLabel}，路径 ${workspacePath}`}
              title={workspacePath}
            >
              <span className="si-project-name">{workspaceLabel || "工作区"}</span>
              {workspacePath ? (
                <span className="si-project-parent">
                  {workspaceParent(workspacePath, workspaceLabel)}
                </span>
              ) : null}
            </span>
          </span>
        </div>
      </PanelSection>

      <PanelSection {...sectionProps("context", "上下文")}>
        {hasContextData ? (
          <div className="si-context-card" data-si-context-card="">
            <button
              type="button"
              className="si-context-current insights-context-head"
              aria-label="打开上下文时间线"
              onClick={onOpenTimeline}
            >
              <span className="si-context-figure">
                <strong>{formatPanelTokens(info.used)}</strong>
                {` / ${info.max > 0 ? formatPanelTokens(info.max) : "—"} tokens`}
              </span>
              <span className="si-context-percent">
                {info.max > 0 ? `${percent.toFixed(1)}%` : "—"}
              </span>
              <span className="si-context-arrow" aria-hidden="true">
                <Icon name="chevron-right" size={12} />
              </span>
            </button>

            {insightsError ? (
              <div className="si-context-error" role="alert">
                <span>{insightsError}</span>
                <button type="button" onClick={onRetry} aria-label="重试读取会话洞察">
                  <Icon name="refresh" size={12} />
                  重试
                </button>
              </div>
            ) : null}

            <div
              id={`${baseId}-context-card-body`}
              className="si-context-collapsible"
              hidden={contextFolded}
            >
              <div
                className="si-context-bar insights-composition-bar"
                role="img"
                aria-label={`上下文组成（估算）${compositionLabel ? `：${compositionLabel}` : "：暂无组成数据"}`}
                data-si-context-bar=""
              >
                {parts.map((part) => (
                  <span
                    key={part.key}
                    className={`si-context-segment insights-composition-segment${
                      part.tokens <= 0 ? " is-zero" : ""
                    }`}
                    data-context-part={part.key}
                    style={{ flexGrow: Math.max(0, part.tokens), background: part.color }}
                    aria-hidden="true"
                  />
                ))}
              </div>

              <div className="si-context-chart-head">
                <span>增量</span>
                <button
                  type="button"
                  className="si-context-timeline"
                  aria-label="打开上下文时间线"
                  onClick={onOpenTimeline}
                >
                  时间线
                  <Icon name="chevron-right" size={12} />
                </button>
              </div>
              <ContextDeltaChart
                steps={steps}
                loading={insightsLoading && steps.length === 0}
                onOpenStep={onOpenTimeline}
              />
            </div>

            <div className="si-context-foot insights-stats">
              {insights?.truncated && insights.messageCount > 0 ? (
                <span className="si-context-scope">
                  统计范围：最近 {insights.messageCount} 条消息
                </span>
              ) : null}
              {stat("工具", insights ? insights.toolCalls : "—")}
              <span className="si-context-sep" aria-hidden="true">·</span>
              {stat("命令", insights ? insights.commandRuns : "—")}
              <span className="si-context-sep" aria-hidden="true">·</span>
              {stat("技能", insights ? insights.skillLoads : "—")}
              <span className="si-context-sep" aria-hidden="true">·</span>
              {stat("子 Agent", subagents.length)}
              <button
                type="button"
                className="si-context-fold"
                aria-label={contextFolded ? "展开上下文详情" : "折叠上下文详情"}
                aria-expanded={!contextFolded}
                aria-controls={`${baseId}-context-card-body`}
                onClick={() => setContextFolded((current) => !current)}
              >
                <Icon name="chevron-down" size={12} />
              </button>
            </div>
          </div>
        ) : insightsLoading ? (
          <div className="si-context-state" aria-busy="true">
            <ContextDeltaChart steps={[]} loading />
            <span className="si-sr-only" role="status">正在读取会话洞察</span>
          </div>
        ) : insightsError ? (
          <div className="si-context-error si-context-error-standalone" role="alert">
            <span>{insightsError}</span>
            <button type="button" onClick={onRetry} aria-label="重试读取会话洞察">
              <Icon name="refresh" size={12} />
              重试
            </button>
          </div>
        ) : (
          <div className="si-context-empty">
            发起一轮对话后，这里会展示每次模型请求的上下文构成
          </div>
        )}
      </PanelSection>

      {subagents.length > 0 ? (
        <PanelSection {...sectionProps("subagents", "子智能体", subagents.length)}>
          <SubagentList items={subagents} onOpen={onOpenSubagent} now={now} />
        </PanelSection>
      ) : null}

      {info.used > 0 ? (
        <section
          className="si-context-summary"
          aria-label="上下文用量摘要"
          data-si-context-summary=""
        >
          <ContextUsageSummary info={info} composition={insights?.composition} />
        </section>
      ) : null}
    </div>
  );
}
