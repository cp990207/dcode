import type { ChatAttempt, ChatConversationSummary, WebMode } from "./types";

export const WEB_MODE_LABELS: Record<WebMode, string> = {
  auto: "联网 · 自动",
  always: "联网 · 始终",
  off: "联网 · 关闭",
};

export const WEB_MODE_DESCRIPTIONS: Record<WebMode, string> = {
  auto: "由模型判断是否需要联网，按需检索（推荐）",
  always: "每个可执行问题都固定检索网页（强制触发）",
  off: "不调用网页搜索工具，只使用模型回答",
};

export function searchServiceLabel(service: "deepseek" | "zhipu"): string {
  return service === "deepseek" ? "DeepSeek Search API" : "智谱网络搜索";
}

export function attemptStatusLabel(status: ChatAttempt["status"]): string {
  switch (status) {
    case "accepted":
      return "已接受，正在准备回答";
    case "confirming":
      return "等待搜索授权";
    case "searching":
      return "正在搜索网页";
    case "streaming":
      return "正在回答";
    case "done":
      return "回答完成";
    case "cancelled":
      return "已停止";
    case "error":
      return "回答失败";
    case "interrupted":
      return "已中断";
  }
}

export function formatChatTimestamp(value: string | undefined): string {
  if (!value) return "时间未知";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZoneName: "short",
  }).format(date);
}

export function formatChatClock(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export type ConversationGroupId = "pinned" | "today" | "yesterday" | "past7" | "older";

export interface ConversationGroup {
  id: ConversationGroupId;
  label: string;
  items: ChatConversationSummary[];
}

export function groupConversations(
  conversations: ChatConversationSummary[],
  now = new Date(),
): ConversationGroup[] {
  const today = startOfDay(now);
  const day = 24 * 60 * 60 * 1000;
  const groups: ConversationGroup[] = [
    { id: "pinned", label: "置顶", items: [] },
    { id: "today", label: "今天", items: [] },
    { id: "yesterday", label: "昨天", items: [] },
    { id: "past7", label: "过去 7 天", items: [] },
    { id: "older", label: "更早", items: [] },
  ];
  for (const conversation of conversations) {
    const updated = new Date(conversation.updatedAt).getTime();
    if (conversation.pinned) groups[0].items.push(conversation);
    else if (updated >= today) groups[1].items.push(conversation);
    else if (updated >= today - day) groups[2].items.push(conversation);
    else if (updated >= today - day * 7) groups[3].items.push(conversation);
    else groups[4].items.push(conversation);
  }
  return groups.filter((group) => group.items.length > 0);
}

export function filterLocalConversations(
  conversations: ChatConversationSummary[],
  query: string,
): ChatConversationSummary[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return conversations;
  return conversations.filter((conversation) =>
    `${conversation.title}\n${conversation.preview}`.toLocaleLowerCase().includes(needle),
  );
}
