import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { Icon } from "../components/Icon";
import { ModelMenu, type ModelMenuProvider } from "../app/ModelMenu";
import { isComposingKeyboardEvent, shouldSubmitOnEnter } from "../app/composerCommands";
import { SearchControl } from "./SearchControl";
import type { ChatModel, ModelSelection, WebMode } from "./types";

export interface ChatComposerProps {
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  running: boolean;
  busy: boolean;
  canSend: boolean;
  available: boolean;
  home?: boolean;
  models: ChatModel[];
  selectedModel?: ModelSelection;
  modelIssue?: string;
  onSelectModel: (model: ModelSelection) => void;
  webMode: WebMode;
  onWebModeChange: (mode: WebMode) => void;
  onOpenSettings: () => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

function modelProviders(models: ChatModel[]): ModelMenuProvider[] {
  const groups = new Map<string, ModelMenuProvider>();
  for (const model of models) {
    let group = groups.get(model.providerId);
    if (!group) {
      group = { providerId: model.providerId, providerName: model.providerName, models: [] };
      groups.set(model.providerId, group);
    }
    group.models?.push({ modelId: model.modelId, config: { enabled: true } });
  }
  return [...groups.values()];
}

export function ChatComposer({
  draft,
  onDraftChange,
  onSend,
  onStop,
  running,
  busy,
  canSend,
  available,
  home = false,
  models,
  selectedModel,
  modelIssue,
  onSelectModel,
  webMode,
  onWebModeChange,
  onOpenSettings,
  textareaRef,
}: ChatComposerProps) {
  const composingRef = useRef(false);
  const providers = modelProviders(models);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, home ? 52 : 44), 180)}px`;
  }, [draft, home, textareaRef]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter") return;
    if (event.repeat || composingRef.current || isComposingKeyboardEvent(event.nativeEvent)) return;
    if (!shouldSubmitOnEnter(event.nativeEvent)) return;
    event.preventDefault();
    if (running || busy || !canSend || !available) return;
    onSend();
  };

  return (
    <div className={`chat-composer${home ? " chat-composer-home" : ""}`} data-running={running}>
      <textarea
        ref={textareaRef}
        value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={onKeyDown}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "none";
        }}
        placeholder={home ? "问点什么，或查查最新消息…" : "继续提问…"}
        aria-label={home ? "新对话输入框" : "对话输入框"}
        rows={home ? 2 : 1}
      />
      {modelIssue ? <div className="chat-composer-issue" role="alert">{modelIssue}</div> : null}
      <div className="chat-composer-toolbar">
        <div className="chat-composer-tools">
          <ModelMenu
            providers={providers}
            config={selectedModel ? { modelSelection: selectedModel } : {}}
            fallbackLabel="选择模型"
            disabled={!available || models.length === 0}
            onSwitch={async (providerId, modelId) => onSelectModel({ providerId, modelId })}
          />
          {models.length === 0 ? (
            <button type="button" className="chat-model-setup" onClick={onOpenSettings}>
              去设置
            </button>
          ) : null}
          <SearchControl value={webMode} onChange={onWebModeChange} disabled={!available} />
        </div>
        {running ? (
          <button
            type="button"
            className="send-button stop chat-send-button"
            aria-label="停止回答"
            title="停止本轮回答"
            onClick={onStop}
          >
            <Icon name="stop" size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="send-button chat-send-button"
            aria-label="发送消息"
            title="发送消息（Enter）"
            disabled={!canSend || busy || !available}
            onClick={onSend}
          >
            <Icon name="send" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
