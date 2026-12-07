# Phase 14 Gate G14：工具调用过程与折叠语义（2026-12-07）

> 结论：**工程验收与独立验收均通过，已合并 `main` 并收口**。分支 `fix/tool-timeline-collapse` 基于 `main` @ `9c838e9`；产品版本保持 `0.13.0`。独立验收者复跑 8 组命令全部 exit 0，返回 `passed=true`；annotated tag `phase-14-done`。
> 计划：[plans/phase-14-tool-timeline.md](../plans/phase-14-tool-timeline.md)；调研：[docs/research/tool-timeline-ux-2026-12-07.md](research/tool-timeline-ux-2026-12-07.md)。
> 证据：`artifacts/e2e/`、`artifacts/visual/`、`artifacts/p5/ux-e2e/`（gitignored）。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P14-0 | 审计、计划、分支 | ✅ | UX-058…066；DSH 只读参考；`fix/tool-timeline-collapse` |
| P14-1 | 折叠语义与状态 | ✅ | 全局只控制工具组；单轮 divider 保留整轮折叠；按会话 key 重置；多工具组独立 |
| P14-2 | 工具过程展示 | ✅ | `ToolCall.tsx`；状态汇总、当前目标、类型图标、错误自动展开、准确空态、IO 复制 |
| P14-3 | 样式与响应式 | ✅ | `styles-tools.css`；桌面一行/窄屏两行；明暗与 reduced-motion |
| P14-4 | 测试与视觉 | ✅ | 364 单测；真实工具链 smoke；多组/错误态 E2E；视觉 60 张 |
| P14-5 | 回归与文档 | ✅ | 构建、UX、核心边界、文档同步；独立验收 `passed=true`；已合并 `main`，tag `phase-14-done` |

## 2. 最终回归

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功；生成 `version.json`；UI 0.13.0 |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | **50 文件 / 364 通过** |
| Web 冒烟 | `bash scripts/e2e-smoke.sh` | **PASS**（真实 Write 工具链、历史/运行默认、全局工具折叠、多组独立、错误态、结论可见） |
| UX E2E | `bash scripts/e2e-ux.sh` | **PASS** |
| 视觉 | `bash scripts/e2e-visual.sh --update` + `bash scripts/e2e-visual.sh` | **60 张 PASS**（新增 `tool-process` / `tool-error`） |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | **PASS**（核心零修改） |
| 长会话 | smoke 内置 `?perf=500` | 195ms / 21,590 节点 / 60fps |

## 3. 关键验收

**G1 结论保留**

- 全局“收起全部工具”后，所有 `.tool-group-head` 为 `aria-expanded=false`、工具 body 为 0；`.turn.is-collapsed` 为 0；最终助手消息仍可见。
- “展开全部工具”恢复所有工具组，并能打开被手动折叠的轮次。
- 单轮 divider 仍可显式折叠/展开整轮，标题明确“折叠本轮（含最终回答）”。

**G2 独立状态与默认策略**

- 同一轮“工具 → 助手说明 → 工具”有两个工具组；收起第一组不影响第二组。
- 快照尾部没有轮次头时，leading 工具组仍显示全局工具栏，可展开/收起且结论保留。
- 运行轮首次挂载默认展开，轮次结束后不自动收起；刷新后历史轮默认收起。
- 全局命令只记录点击时已存在的工具组首行 rowId；新增组按运行/历史默认策略挂载；`ChatView` 按会话 key 重置。

**G3 状态与排障**

- 工具组显示成功、失败、取消、等待、进度与 `+N`；运行中收起时显示当前工具名和目标摘要。
- `error` / `failed` 工具卡自动展开；用户手动收起后，无关更新不会重新打开。
- 运行、审批、取消、成功无输出、错误无详情分别显示准确文案。
- 参数与输出分区限高、可复制；diff 继续复用现有 `DiffView`。

**G4 视觉与可达性**

- 常见工具使用语义图标；状态同时有文字与色调，不只靠颜色。
- `aria-expanded`、`aria-busy`、`role=status` 与完整摘要可访问名称。
- light/dark × 1280/768 共 60 张基线通过；窄屏无横向溢出。

## 4. 自评分

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 9.5/10 | 误收起结论修复，工具过程展示有明确 UX 改进 |
| 可验证性 | 9.5/10 | 纯函数 + 静态渲染 + 真实工具链 + 多组/错误态 + 视觉基线 |
| 代码质量 | 9/10 | 工具组件抽取，状态边界清楚；无核心/协议改动 |
| 回归安全 | 9.5/10 | 单测、构建、smoke、UX、视觉、边界全绿；500 轮 60fps |
| 文档追溯 | 9/10 | 调研、计划、Gate、经验、路线图与状态同步 |

## 5. 已知限制

- 工具组展开状态不持久化；刷新后仍按运行/历史策略初始化。
- 未实现工具调用树、文件预览跳转或结构化 Read/Bash/Search 专用卡片。
- 工具结果仍以通用文本/JSON 与现有 diff 展示为主。
- 本轮未重打包桌面产物；UI 构建与 Web 回归覆盖本次改动。
- 独立验收观察到 Vite >500kB chunk 警告、Node 24.23.0 与 CLI 声明 24.14.0 不一致、task-index/CUA 日志噪声；均未导致失败，本轮不改工具链或核心。
- smoke 性能门禁实际为 `fps>=30`，本轮实测输出 `fps=60`。

## 6. 收口状态

- [x] 代码与测试完成
- [x] 文档与经验库同步
- [x] 独立验收 `passed=true`
- [x] 合并 `main` 并删除修复分支
