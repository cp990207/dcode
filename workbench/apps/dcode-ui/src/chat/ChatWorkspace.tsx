import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { ChatComposer } from "./ChatComposer";
import { ChatHome } from "./ChatHome";
import { ChatThread } from "./ChatThread";
import { SearchAuthDialog } from "./SearchAuthDialog";
import type { ChatController } from "./useChatController";
import type { ModelSelection } from "./types";

export function ChatWorkspace({
  chat,
  draft,
  onDraftChange,
  onDraftAccepted,
  readingPositions,
  onSavePosition,
  onOpenSettings,
  onOpenSearchSettings,
  onOpenSource,
}: {
  chat: ChatController;
  draft: string;
  onDraftChange: (value: string) => void;
  onDraftAccepted: (chatId: string, frozenDraft: string, wasNew: boolean) => void;
  readingPositions: Record<string, number>;
  onSavePosition: (chatId: string, top: number) => void;
  onOpenSettings: () => void;
  onOpenSearchSettings: () => void;
  onOpenSource: (turnId: string, attemptId: string, sourceId?: string) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previousChatRef = useRef(chat.activeConversationId);
  const [actionError, setActionError] = useState<string>();
  const runningRequestId = chat.actions.runningRequestIdForChat(chat.activeConversationId);
  const running = Boolean(runningRequestId);
  const canSend = Boolean(
    chat.available &&
      chat.initialized &&
      draft.trim() &&
      chat.selectedModel &&
      !chat.sending &&
      !running,
  );

  useEffect(() => {
    if (previousChatRef.current === chat.activeConversationId) return;
    previousChatRef.current = chat.activeConversationId;
    if (!chat.activeConversationId) requestAnimationFrame(() => textareaRef.current?.focus());
  }, [chat.activeConversationId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => textareaRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const send = async () => {
    if (!canSend || chat.sending || running) return;
    const frozenDraft = draft;
    const wasNew = !chat.activeConversationId;
    setActionError(undefined);
    try {
      const accepted = await chat.actions.sendMessage({ text: frozenDraft });
      onDraftAccepted(accepted.chatId, frozenDraft, wasNew);
      requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const fillPrompt = useCallback(
    (prompt: string, mode: "replace" | "append") => {
      onDraftChange(mode === "replace" ? prompt : `${draft.trimEnd()}\n${prompt}`);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [draft, onDraftChange],
  );

  const composer = (
    <ChatComposer
      draft={draft}
      onDraftChange={onDraftChange}
      onSend={() => void send()}
      onStop={() => {
        if (runningRequestId) {
          void chat.actions.cancel(runningRequestId).catch((cause: unknown) => {
            setActionError(cause instanceof Error ? cause.message : String(cause));
          });
        }
      }}
      running={running}
      busy={chat.sending}
      canSend={canSend}
      available={chat.available}
      home={!chat.activeConversation}
      models={chat.models}
      selectedModel={chat.selectedModel}
      modelIssue={chat.modelIssue}
      onSelectModel={(model: ModelSelection) => chat.actions.selectModel(model)}
      webMode={chat.webMode}
      onWebModeChange={(mode) => void chat.actions.setWebMode(mode)}
      onOpenSettings={onOpenSettings}
      textareaRef={textareaRef}
    />
  );

  return (
    <div className="chat-workspace" aria-busy={chat.sending || running}>
      {!chat.available ? (
        <div className="chat-unavailable" role="status">
          <Icon name="info" size={16} />
          <span>当前环境未接入独立对话服务。请求不会发送给 Code；请使用桌面版或测试适配器。</span>
        </div>
      ) : null}
      {actionError ? <div className="chat-inline-error chat-workspace-error" role="alert">{actionError}</div> : null}
      {!chat.activeConversationId ? (
        <ChatHome draft={draft} composer={composer} onFillPrompt={fillPrompt} />
      ) : chat.activeConversation ? (
        <>
          <ChatThread
            conversation={chat.activeConversation}
            runningRequestIds={chat.runningRequestIds}
            searchDetails={chat.searchDetails}
            notices={chat.notices}
            savedPosition={readingPositions[chat.activeConversation.id]}
            onSavePosition={onSavePosition}
            onOpenSource={onOpenSource}
            onOpenSettings={onOpenSearchSettings}
            onRetry={(turnId, mode) => {
              setActionError(undefined);
              void chat.actions
                .retry(chat.activeConversation!.id, turnId, mode)
                .catch((cause: unknown) => setActionError(cause instanceof Error ? cause.message : String(cause)));
            }}
            onCancel={(requestId) => {
              void chat.actions.cancel(requestId).catch((cause: unknown) => {
                setActionError(cause instanceof Error ? cause.message : String(cause));
              });
            }}
          />
          <div className="chat-composer-dock">{composer}</div>
        </>
      ) : (
        <div className="chat-thread-loading" role="status">正在加载对话…</div>
      )}
      {chat.pendingSearch ? (
        <SearchAuthDialog
          pending={chat.pendingSearch}
          onDecision={async (decision, query) => {
            await chat.actions.confirmSearch(decision, query);
          }}
        />
      ) : null}
    </div>
  );
}
