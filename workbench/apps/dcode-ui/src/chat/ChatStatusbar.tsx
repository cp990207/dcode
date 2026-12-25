import { attemptStatusLabel } from "./chatFormat";
import type { ChatController } from "./useChatController";

export function ChatStatusbar({ chat }: { chat: ChatController }) {
  const label = !chat.available
    ? "对话服务未接入"
    : !chat.initialized || chat.loading
      ? "对话服务连接中"
      : chat.error
        ? "对话服务异常"
        : "对话服务已连接";
  return (
    <footer className="statusbar chat-statusbar" aria-label="对话服务状态">
      <span
        className={`chat-service-state ${chat.available && chat.initialized && !chat.error ? "connected" : "disconnected"}`}
        role="status"
        aria-live="polite"
      >
        <span className="conn-dot" aria-hidden="true" />
        <span>{label}</span>
      </span>
      <span className="statusbar-spacer" />
      {chat.activeAttempt ? <span>{attemptStatusLabel(chat.activeAttempt.attempt.status)}</span> : null}
    </footer>
  );
}
