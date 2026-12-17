# 阻塞交互与授权选择缺失调研

> 日期：2026-12-16
> 范围：dcode UI / V4 客户端集成层；ZCode 核心、协议与桌面壳只读。

## 用户反馈

开启“完全访问”后，部分操作仍提示需要授权，但界面没有可选择或可点击的授权入口，怀疑选择项被遮挡。

## 已确认根因

1. dcode 只查找并渲染 `pendingInteractions[kind="permission"]`，完全忽略 `kind="userInput"`。
2. V4 将 `ExitPlanMode`、`AskUserQuestion` 等需要用户选择的阻塞请求投影为 `userInput`，不是 `permission`。
3. 用户本机 2026-12-16 的运行日志记录了 `mode="yolo"` 下的 `ExitPlanMode` 请求，规则为 `tool.userInteraction`；因 dcode 没有渲染入口，用户最终停止任务，核心收到 `Permission request cancelled`。
4. 侧栏的 `sessionStatus` 已能显示“等待回答”，但主视图没有对应面板，形成状态可见、操作不可达的死角。
5. 权限面板还只读取 `payload.options`，没有合并 V4 的 `fullAccessOption`；`modeSwitch="fullAccessOnly"` 时甚至会缺少核心支持的“允许并切换到完全访问”入口。
6. 390px 窄屏下移动侧边栏使用 `z-index:45`，原审批面板只有普通文档流层级；真实 E2E 截图证实侧边栏会盖住批准、反馈和拒绝按钮，形成“有审批但点不到”的第二条路径。

## 修复规则

- 主视图按 `pendingInteractions` 的原始顺序选择首个可渲染的 `permission` 或 `userInput`，其他特殊交互不抢占位置。
- `permission` 继续使用现有审批卡，并合并 `fullAccessOption`；`fullAccessOnly` 缺少显式选项时合成核心约定选项。
- `userInput` 渲染为内联阻塞面板，不引入永久遮罩：
  - 计划审批显示批准、反馈和拒绝入口；
  - AskUserQuestion 支持单选、多选、自定义回答、上下题和跳过；
  - 简单 userInput 支持协议选项与 freeText；
  - 所有回答通过 `resolveInteraction` 回传，失败时保留面板并显示错误。
- 阻塞交互出现时自动收起移动侧边栏和上下文浮层；审批/交互面板层级高于移动侧边栏，避免窄屏遮挡。
- 状态栏将 `userInput` 显示为“待回答”，与侧栏一致。
- 不改 ZCode 核心、V4 schema、Server API 或桌面壳。

## 验收标准

1. UI 单测覆盖选项合并、计划审批/问答响应内容与静态渲染。
2. UX E2E 在完全访问模式下触发真实 `ExitPlanMode`，断言计划审批面板可见、按钮未被遮挡且可点击，批准后任务继续。
3. 390px 窄屏验证面板不横向溢出，主要操作按钮在视口内。
4. 生产构建、类型检查、Lint、smoke、视觉与核心边界通过。
5. 独立验证者用真实命令复跑，`passed=true` 后才交付。
