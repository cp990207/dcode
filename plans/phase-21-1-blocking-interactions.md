# Phase 21.1 阻塞交互与授权选择修复

> 日期：2026-12-17
> 分支：`phase/21-statusbar-token-rate`
> 范围：dcode UI / V4 客户端集成层；ZCode 核心、V4 schema、Server API 与桌面壳只读。

## 问题

用户反馈完全访问下仍出现授权提示，但没有可点击的选择入口。调研确认两条路径：

1. dcode 只渲染 `permission`，忽略 V4 的 `userInput`；`ExitPlanMode` / `AskUserQuestion` 因而永久等待。
2. 390px 窄屏下移动侧边栏层级高于审批面板，真实截图证实批准/反馈/拒绝按钮被遮挡。

## 实施

- 按 `pendingInteractions` 原始顺序选择首个 `permission` / `userInput`。
- 权限选项合并 `fullAccessOption`，`fullAccessOnly` 缺少显式选项时按核心约定合成。
- 新增内联 `UserInputPanel`：计划审批、单选/多选问答、自定义回答、上下题、跳过与失败重试。
- `resolveInteraction` 贯通 `optionId/freeText/action/content` 完整应答。
- 阻塞交互出现时收起移动侧边栏和上下文浮层；面板层级高于移动侧边栏。
- 状态栏将 `userInput` 显示为“待回答”。

## 验收

- UI 单测、生产构建、类型检查、Lint 0 error。
- UX E2E：完全访问 + Plan 闸门下真实 `ExitPlanMode`，桌面与 390px 按钮可见可点，批准后任务继续。
- smoke 60fps、视觉 80 张、核心边界 19,356 文件零意外差异。
- 便携预览包 `0.16.1-phase21-preview.3`，桌面七项回归 7/7。
- 全新独立验证者真实复跑并返回 `passed=true`。
