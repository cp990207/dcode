import { Icon } from "../components/Icon";

const SHORTCUTS: Array<[string, string]> = [
  ["Ctrl 1 / 2 / 3", "切换 Code / 对话 / 工作"],
  ["Ctrl K", "打开命令面板"],
  ["Ctrl N", "新建会话"],
  ["Ctrl B", "折叠/展开侧边栏"],
  ["Ctrl ,", "打开设置"],
  ["Enter", "发送消息"],
  ["Shift Enter", "输入换行"],
  ["A", "审批：允许一次"],
  ["Shift A", "审批：总是允许"],
  ["D", "审批：拒绝"],
  ["?", "打开快捷键帮助"],
  ["Esc", "关闭浮层/面板"],
];

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className="shortcut-help"
        role="dialog"
        aria-modal="true"
        aria-label="快捷键帮助"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="shortcut-head">
          <span className="shortcut-title">快捷键</span>
          <button type="button" className="shortcut-close" aria-label="关闭快捷键帮助" onClick={onClose}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="shortcut-list">
          {SHORTCUTS.map(([keys, label]) => (
            <div className="shortcut-row" key={keys}>
              <kbd>{keys}</kbd>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <div className="shortcut-hint">输入框内不触发字符快捷键，Ctrl 组合键除外。</div>
      </section>
    </div>
  );
}
