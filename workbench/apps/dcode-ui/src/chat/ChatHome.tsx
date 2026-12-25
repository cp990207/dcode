import { useState, type ReactNode } from "react";
import { BrandMark } from "../components/BrandMark";
import { Icon } from "../components/Icon";
import { ConfirmDialog } from "../components/ConfirmDialog";

export interface ChatQuickStart {
  id: "news" | "compare" | "polish";
  label: string;
  prompt: string;
  icon: "search" | "layers" | "edit";
}

export const CHAT_QUICK_STARTS: ChatQuickStart[] = [
  {
    id: "news",
    label: "查最新消息",
    prompt: "帮我查一下今天的热门科技新闻，给出发布时间和来源。",
    icon: "search",
  },
  {
    id: "compare",
    label: "帮我做比较",
    prompt: "请帮我比较这些选项的优缺点，并结合我的需求给出建议。",
    icon: "layers",
  },
  {
    id: "polish",
    label: "润色一段话",
    prompt: "请帮我润色下面这段话，保留原意，让表达更自然、清晰。",
    icon: "edit",
  },
];

export function ChatHome({
  draft,
  composer,
  onFillPrompt,
}: {
  draft: string;
  composer: ReactNode;
  onFillPrompt: (prompt: string, mode: "replace" | "append") => void;
}) {
  const [pending, setPending] = useState<ChatQuickStart>();
  const choose = (prompt: ChatQuickStart) => {
    if (draft.trim()) setPending(prompt);
    else onFillPrompt(prompt.prompt, "replace");
  };

  return (
    <section className="chat-home" aria-label="对话首页">
      <div className="chat-home-content">
        <BrandMark className="chat-home-brand" size={40} />
        <h1>今天想聊点什么？</h1>
        <div className="chat-home-composer">{composer}</div>
        <div className="chat-home-quick" role="group" aria-label="快捷开始">
          {CHAT_QUICK_STARTS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chat-home-quick-item"
              onClick={() => choose(item)}
            >
              <Icon name={item.icon} size={15} />
              <span>{item.label}</span>
              <Icon name="chevron-right" size={12} className="chat-home-quick-arrow" />
            </button>
          ))}
        </div>
      </div>
      {pending ? (
        <ConfirmDialog
          title="输入框已有内容"
          description={`“${pending.label}”只会填入草稿，不会自动发送。选择如何保留当前内容。`}
          confirmLabel="替换"
          cancelLabel="取消"
          alternateLabel="追加到末尾"
          onCancel={() => setPending(undefined)}
          onConfirm={() => {
            onFillPrompt(pending.prompt, "replace");
            setPending(undefined);
          }}
          onAlternate={() => {
            onFillPrompt(pending.prompt, "append");
            setPending(undefined);
          }}
        />
      ) : null}
    </section>
  );
}
