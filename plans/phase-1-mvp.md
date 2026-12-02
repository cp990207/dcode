# Phase 1：垂直切片 MVP 计划

> 状态：**已完成（MVP）**（2026-12-02）
> 目标：新 UI 驱动 ZCode Agent 核心，完成一次真实闭环；不修改核心。
> 验证证据：`artifacts/ux-baseline/dcode-ui-*.png`、`artifacts/spikes/s1-connect.log`。

## 0. 完成情况

| 项 | 状态 | 证据 |
| --- | --- | --- |
| P1-1 工程骨架 | ✅ | build/test 通过；`dcode-ui-shell.png` |
| P1-2 连接层 | ✅ | 连接、建项目/会话、发消息、流式回复；`dcode-ui-connected.png` |
| P1-3 时间线 | ✅ | 轮次、流式文本、工具卡、错误态 |
| P1-4 审批 | ✅ | `pendingInteractions` + Allow once 回传；`dcode-ui-tool-card.png` |
| P1-5 diff | ✅ | 真实 Edit 后 `file_diff` 渲染；`dcode-ui-diff.png` |
| P1-6 会话恢复 | ✅ | 刷新后恢复标题与历史行 |
| P1-7 闭环 | ✅ | 同一会话 Read → Edit（审批）→ 文件真实修改（`rg` 验证） |

**已知限制**：模型为本地 mock（机制验证）；没有会话列表/多会话；没有自动化 Playwright 用例（手工浏览器验证 + 单元测试 7 个）。

## 1. 范围

### Must

- 单工作区、单会话。
- 新建会话、发送消息、流式回复。
- 工具调用卡片（参数/结果/错误）。
- 审批请求与响应（允许一次/拒绝）。
- diff 展示（至少工具结果中的文件变更）。
- 会话持久化与刷新恢复。
- 错误态、断流提示、重试。
- 用量/耗时展示（能取到就显示，取不到则隐藏）。

### Should

- 会话列表、重命名。
- 中断/停止。
- 计划模式展示。
- 上下文压力展示（若 ZCode 暴露）。

### 不做

- 多工作区、多会话并行。
- MCP/Skills/Hooks 的设置界面。
- 子 Agent 可视化。
- 远程开发、桌面壳。
- 移动端、主题系统。

## 2. 工程结构（计划）

```text
workbench/
├── apps/
│   └── dcode-ui/              # 我们的新 UI（tracked）
│       ├── src/
│       │   ├── main.tsx
│       │   ├── app/           # 路由/布局
│       │   ├── zcode/         # 连接、V4 投影、命令
│       │   ├── components/    # 时间线、工具卡、审批、diff、用量
│       │   └── styles/
│       ├── package.json
│       └── vite.config.ts
├── packages/
│   └── ui-dsh/                # 从 DSH 复制的视觉原语（MIT 声明）
└── scripts/
    └── sync-to-workcopy.sh    # 同步到 workbench/.work/zcode
```

- 运行时：`workbench/.work/zcode`（gitignore），把 `apps/dcode-ui` 同步进去，加入 ZCode pnpm workspace。
- 源码唯一事实源：`workbench/apps/dcode-ui` 与 `workbench/packages/ui-dsh`。
- 不复制 ZCode Agent 核心；不修改 `references/`。

## 3. 里程碑

### P1-1 工程骨架

- 创建 `dcode-ui`（React 19 + Vite + TS）。
- 接入 Vitest；创建空白页面。
- 同步脚本：把 app 复制进工作副本，加入 `pnpm-workspace.yaml`。
- **验收**：`pnpm build` 成功；`pnpm dev` 可访问；同步脚本可重复执行。

### P1-2 ZCode 连接层

- `connectViaWebSocket` → V4 握手。
- sessions-index 订阅；conversation 订阅。
- 命令封装：`createSession`、`sendText`、`stop`、`resolveInteraction`。
- **验收**：Node/浏览器脚本能连接 ZCode Server，创建会话并收到流式事件。

### P1-3 时间线与流式消息

- 时间线：用户/助手/工具/轮次尾。
- 流式：`assistantText` + delta 追加；代码块/ Markdown。
- 状态：完成、耗时、错误。
- **验收**：一次真实/mock 会话完整渲染；刷新后恢复。

### P1-4 工具卡与审批

- 工具卡：名称、参数、结果、错误、状态、可折叠。
- 审批：从 `pendingInteractions` 生成卡片，回传 `resolveInteraction`。
- **验收**：mock 工具调用与审批决策闭环。

### P1-5 Diff

- `DiffHunk[]` 渲染（行内/并排），文件路径、增删计数。
- 从 `conversationFileChangesV4` 与工具结果提取。
- **验收**：多文件变更正确显示。

### P1-6 持久化与恢复

- 刷新后重订阅、恢复会话；断流重试。
- **验收**：刷新/重启后会话可恢复；模拟断流可重连。

### P1-7 端到端验证

- 在真实小仓库完成“读码 → 改码 → 跑测试 → 修复”。
- 用 mock provider 做自动化 E2E；真实模型作为手工验证。
- **验收**：E2E 通过；核心零修改（`verify-references.sh`）；日志完整。

## 4. 测试策略

| 层级 | 手段 |
| --- | --- |
| 单元 | Vitest：投影、映射、工具状态机 |
| 集成 | ZCode Server + mock provider；连接/会话/审批 |
| E2E | Playwright：发送消息、工具卡、审批、diff、刷新恢复 |
| 视觉 | Playwright 截图（关键页面） |
| 契约 | `scripts/verify-references.sh` |

## 5. 风险

| 风险 | 对策 |
| --- | --- |
| ZCode 依赖安装失败 | 先只跑 server + mock provider；必要时用协议 fixture |
| V4 恢复语义复杂 | happy path 优先；gap 时重新订阅 |
| DSH 组件复制后样式不兼容 | 先复制零 Cordis 原语，逐步替换 |
| 工作副本与源码不同步 | 同步脚本 + 每次运行前重建 app 目录 |
| 真实模型不可用 | mock provider 完成机制验证，live 标注待用户环境 |
