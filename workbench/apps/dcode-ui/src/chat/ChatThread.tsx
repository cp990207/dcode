import { Fragment, useMemo } from "react";
import { CopyButton } from "../components/CopyButton";
import { Icon } from "../components/Icon";
import { MarkdownView } from "../markdown/MarkdownView";
import {
  buildCitationIndex,
  expandChatCitations,
  inlinePlainText,
  prepareCitationSource,
  renderCitationText,
} from "./citations";
import { attemptStatusLabel, formatChatClock, formatChatTimestamp } from "./chatFormat";
import { isTerminalAttempt } from "./chatState";
import { useChatScroll } from "./useChatScroll";
import type { ChatSearchDetails } from "./useChatController";
import type { ChatAttempt, ChatConversation, ChatTurn } from "./types";

export interface ChatThreadProps {
  conversation: ChatConversation;
  runningRequestIds: string[];
  searchDetails: Record<string, ChatSearchDetails>;
  notices: Record<string, string>;
  savedPosition?: number;
  onSavePosition: (chatId: string, top: number) => void;
  onOpenSource: (turnId: string, attemptId: string, sourceId?: string) => void;
  onRetry: (turnId: string, mode: "retry" | "model-only" | "web") => void;
  onCancel: (requestId: string) => void;
  onOpenSettings: () => void;
}

function displayAttempt(turn: ChatTurn): ChatAttempt | undefined {
  const active = turn.attempts.find((attempt) => attempt.requestId === turn.activeAttemptId);
  if (active && isTerminalAttempt(active) && (active.status === "error" || !active.text)) {
    const previous = [...turn.attempts].reverse().find(
      (attempt) => attempt.text && attempt.status === "done",
    );
    if (previous) return previous;
  }
  return active ?? turn.attempts.at(-1);
}

function AnswerMetadata({
  turn,
  attempt,
  details,
  citedCount,
  onOpenSources,
}: {
  turn: ChatTurn;
  attempt: ChatAttempt;
  details?: ChatSearchDetails;
  citedCount: number;
  onOpenSources: (turnId: string, attemptId: string) => void;
}) {
  if (citedCount === 0) return null;
  return (
    <div className="chat-answer-metadata">
      <button
        type="button"
        className="chat-source-summary"
        onClick={() => onOpenSources(turn.id, attempt.requestId)}
      >
        <Icon name="search" size={13} />
        <span>已搜索网页 · {citedCount} 个来源</span>
        {attempt.searchedAt ? <time dateTime={attempt.searchedAt}>{formatChatClock(attempt.searchedAt)}</time> : null}
      </button>
      {details && (details.queries.length > 0 || details.searchedAt) ? (
        <details className="chat-search-details">
          <summary>检索详情</summary>
          <div>
            {details.queries.map((query) => <p key={query}>检索词：{query}</p>)}
            {details.searchedAt ? <p>检索时间：{formatChatTimestamp(details.searchedAt)}</p> : null}
            <p>检索次数：{details.searchCount} · 实引来源：{citedCount}</p>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function AssistantAnswer({
  turn,
  attempt,
  active,
  isLast,
  details,
  notice,
  onOpenSource,
  onRetry,
  onOpenSettings,
}: {
  turn: ChatTurn;
  attempt: ChatAttempt;
  active?: ChatAttempt;
  isLast: boolean;
  details?: ChatSearchDetails;
  notice?: string;
  onOpenSource: ChatThreadProps["onOpenSource"];
  onRetry: ChatThreadProps["onRetry"];
  onOpenSettings: () => void;
}) {
  const prepared = useMemo(() => prepareCitationSource(attempt.text), [attempt.text]);
  const citationIndex = useMemo(
    () => buildCitationIndex(prepared.source, attempt.sources),
    [attempt.sources, prepared.source],
  );
  const copyText = useMemo(
    () => expandChatCitations(attempt.text, attempt.sources),
    [attempt.sources, attempt.text],
  );
  const failed = active?.status === "error";
  const retryMode: "retry" | "web" =
    attempt.searchCount > 0 || attempt.webMode === "always" ? "web" : "retry";

  return (
    <article className="chat-assistant-message" aria-label="助手回答">
      {attempt.text ? (
        <MarkdownView
          source={prepared.source}
          renderers={{
            renderText: (text, key) => (
              <Fragment key={key}>
                {renderCitationText(text, {
                  index: citationIndex,
                  sources: attempt.sources,
                  restore: prepared.restore,
                  streaming: attempt.status === "streaming",
                  onOpenSource: (source) => onOpenSource(turn.id, attempt.requestId, source.id),
                })}
              </Fragment>
            ),
            renderLink: (node, key) => (
              <span
                key={key}
                className="chat-inert-link"
                title="模型生成的链接不会自动打开；请使用来源面板中的已验证链接"
              >
                {prepared.restore(inlinePlainText(node.children))}
              </span>
            ),
          }}
        />
      ) : null}
      <div className="chat-answer-actions">
        <CopyButton text={copyText} title="复制回答" className="chat-answer-copy" disabled={!attempt.text} />
        {isLast ? (
          <button
            type="button"
            className="chat-retry-button"
            title={retryMode === "web" ? "重新检索并回答，可能产生额外费用" : "保留问题，重新生成回答"}
            onClick={() => onRetry(turn.id, retryMode)}
          >
            <Icon name="refresh" size={13} />
            {retryMode === "web" ? "重新联网查询" : "重新回答"}
          </button>
        ) : null}
      </div>
      <AnswerMetadata
        turn={turn}
        attempt={attempt}
        details={details}
        citedCount={attempt.status === "done" ? citationIndex.numbered.length : 0}
        onOpenSources={onOpenSource}
      />
      {(notice ?? details?.notice) ? <div className="chat-answer-notice" role="status">{notice ?? details?.notice}</div> : null}
      {failed ? (
        <div className="chat-answer-error" role="alert">
          <strong>回答失败</strong>
          <p>{active?.error?.message ?? "本次回答未能完成，已保留可阅读的版本。"}</p>
          <div className="chat-answer-error-actions">
            <button type="button" className="button" onClick={() => onRetry(turn.id, "retry")}>重试</button>
            {active?.error?.phase === "search" ? (
              <button type="button" className="button" onClick={onOpenSettings}>配置搜索</button>
            ) : null}
            {active?.error?.phase === "search" || attempt.webMode !== "off" ? (
              <button type="button" className="button" onClick={() => onRetry(turn.id, "model-only")}>仅用模型</button>
            ) : null}
            {active?.error?.phase === "search" ? (
              <button type="button" className="button" onClick={() => onRetry(turn.id, "web")}>重新联网</button>
            ) : null}
          </div>
        </div>
      ) : null}
      {active?.status === "cancelled" || active?.status === "interrupted" ? (
        <div className="chat-answer-interrupted" role="status">
          {active.status === "cancelled" ? "已停止" : "已中断"} · 已保留当前内容
        </div>
      ) : null}
    </article>
  );
}

export function ChatThread({
  conversation,
  runningRequestIds,
  searchDetails,
  notices,
  savedPosition,
  onSavePosition,
  onOpenSource,
  onRetry,
  onCancel,
  onOpenSettings,
}: ChatThreadProps) {
  const contentKey = useMemo(
    () =>
      `${conversation.id}:` +
      conversation.turns
        .flatMap((turn) =>
          turn.attempts.map((attempt) => `${attempt.requestId}:${attempt.status}:${attempt.text.length}`),
        )
        .join("|"),
    [conversation],
  );
  const { scrollRef, contentRef, showJump, onScroll, jumpToBottom } = useChatScroll({
    chatId: conversation.id,
    contentKey,
    savedPosition,
    onSavePosition,
  });

  return (
    <div className="chat-thread-shell">
      <div ref={scrollRef} className="chat-thread" onScroll={onScroll} role="log" aria-live="off" aria-label="对话记录" tabIndex={0}>
        <div ref={contentRef} className="chat-thread-content">
          {conversation.turns.map((turn, turnIndex) => {
            const attempt = displayAttempt(turn);
            const active = turn.attempts.find((candidate) => candidate.requestId === turn.activeAttemptId);
            const running = Boolean(active && !isTerminalAttempt(active));
            return (
              <section
                className="chat-turn"
                key={turn.id}
                data-turn-id={turn.id}
                data-attempt-id={attempt?.requestId}
                aria-label={`第 ${turnIndex + 1} 轮对话`}
              >
                <div className="chat-user-message"><p>{turn.userText}</p></div>
                {attempt ? (
                  <AssistantAnswer
                    turn={turn}
                    attempt={attempt}
                    active={active}
                    isLast={turnIndex === conversation.turns.length - 1}
                    details={searchDetails[attempt.requestId]}
                    notice={notices[attempt.requestId]}
                    onOpenSource={onOpenSource}
                    onRetry={onRetry}
                    onOpenSettings={onOpenSettings}
                  />
                ) : null}
                {running && active ? (
                  <div className="chat-turn-status" role="status" aria-live="polite">
                    <span className="chat-status-spinner" aria-hidden="true" />
                    <span>{attemptStatusLabel(active.status)}</span>
                    <button type="button" className="text-action" onClick={() => onCancel(active.requestId)}>停止</button>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
      {showJump ? (
        <button type="button" className="chat-back-to-bottom" onClick={jumpToBottom}>
          <Icon name="chevron-down" size={14} />
          回到底部
        </button>
      ) : null}
      <span className="chat-sr-only" aria-live="polite">
        {runningRequestIds.length > 0 ? "有回答正在进行" : ""}
      </span>
    </div>
  );
}
