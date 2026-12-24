export interface CommandItem {
  id: string;
  label: string;
  group: string;
  keywords?: string;
  hint?: string;
  available?: boolean;
  unavailableReason?: string;
}

export const DESKTOP_COMMANDS: CommandItem[] = [
  { id: "open-logs", label: "打开日志", group: "文件", keywords: "logs 日志目录" },
  { id: "reload", label: "重新加载", group: "文件", hint: "Ctrl R" },
  { id: "quit", label: "退出 dcode", group: "文件", keywords: "quit exit 退出" },
  { id: "edit-undo", label: "撤销", group: "编辑", hint: "Ctrl Z" },
  { id: "edit-redo", label: "重做", group: "编辑", hint: "Ctrl Y" },
  { id: "edit-cut", label: "剪切", group: "编辑", hint: "Ctrl X" },
  { id: "edit-copy", label: "复制", group: "编辑", hint: "Ctrl C" },
  { id: "edit-paste", label: "粘贴", group: "编辑", hint: "Ctrl V" },
  { id: "edit-select-all", label: "全选", group: "编辑", hint: "Ctrl A" },
  { id: "zoom-in", label: "放大", group: "视图", hint: "Ctrl +" },
  { id: "zoom-out", label: "缩小", group: "视图", hint: "Ctrl -" },
  { id: "zoom-reset", label: "重置缩放", group: "视图", hint: "Ctrl 0" },
  { id: "toggle-devtools", label: "开发者工具", group: "视图", keywords: "devtools 调试" },
  { id: "about", label: "关于 dcode", group: "帮助", keywords: "about version 版本" },
  { id: "open-workspace", label: "打开工作区", group: "文件", keywords: "folder directory 目录" },
  { id: "new-session", label: "新建会话", group: "文件", hint: "Ctrl N" },
  { id: "toggle-sidebar", label: "折叠或展开侧栏", group: "视图", hint: "Ctrl B" },
  { id: "toggle-details", label: "打开或关闭详情", group: "视图" },
  {
    id: "toggle-terminal",
    label: "终端",
    group: "视图",
    keywords: "terminal 终端面板",
    available: false,
    unavailableReason: "未接入终端服务",
  },
  { id: "settings", label: "设置", group: "设置", hint: "Ctrl ," },
  { id: "plugins", label: "插件", group: "设置", keywords: "plugins capabilities 能力" },
  { id: "diagnostics", label: "诊断", group: "设置", keywords: "diagnostics 日志" },
  { id: "shortcuts", label: "快捷键", group: "设置", keywords: "shortcuts keyboard 键盘" },
  { id: "theme", label: "切换主题", group: "设置", keywords: "theme dark light 深色 浅色" },
  { id: "mode-code", label: "Code", group: "模式", hint: "Ctrl 1", keywords: "code 代码" },
  { id: "mode-chat", label: "对话", group: "模式", hint: "Ctrl 2", keywords: "chat 聊天" },
  { id: "mode-work", label: "工作", group: "模式", hint: "Ctrl 3", keywords: "work 任务" },
];

export function filterCommands(commands: CommandItem[], query: string): CommandItem[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return commands;

  return commands.filter((command) => {
    const haystack = `${command.label} ${command.group} ${command.keywords ?? ""}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
