# Phase 10 Gate G10：输入、模型与启动体验（2026-12-04）

> 结论：**工程完成；最终回归 10/10 PASS；待合并 `main` 并打 tag `p10-done` / `phase-10-done` / `v0.10.0`**。
> 分支：`phase/10-ergonomics`（基于 `main`，tag `p10-start`）。
> 计划：[plans/phase-10-ergonomics.md](../plans/phase-10-ergonomics.md)；审计：[docs/research/uiux-ergonomics-2026-12.md](research/uiux-ergonomics-2026-12.md)。
> 证据：`artifacts/p5/ux-e2e/`、`artifacts/visual/`、`artifacts/p10/`（gitignored）、`workbench/.work/zcode/apps/dcode-desktop/release/`。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P10-0 | 审计、计划、分支 | ✅ | `p10-start`；UX-048…057；计划落库 |
| P10-1 | `/` 命令面板（命令/技能/智能体） | ✅ | `composerCommands` + `ComposerCommandMenu`；UX E2E 键盘路径 |
| P10-2 | Provider 常用模板（套餐/API） | ✅ | 10 张卡片；access 继承；UX E2E 端点断言 |
| P10-3 | 启动连接降噪 | ✅ | 延迟显示；connected 后台加载；UX E2E 无“连接中” |
| P10-4 | IME / 输入框 / 跟随底部 | ✅ | `shouldSubmitOnEnter`、1–8 行、`scrollFollow` + 回到底部 |
| P10-5 | 回归、Gate、版本、收口 | ✅ | 300 单测；视觉 52；桌面 4/4；`v0.10.0` |

## 2. 最终回归（2026-12-04，`phase/10-ergonomics`）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功（UI 0.10.0） |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 43 文件 / **300 通过** |
| Web 冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS（`/` 面板、IME、输入框高度、Provider 卡片、回到底部） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 视觉 | `bash scripts/e2e-visual.sh` | **52 张通过**（±2 AA 容差；新增 `slash-menu`） |
| 桌面专项 | `bash scripts/test-desktop.sh` | **4/4 PASS**（staging / lifecycle / win-unpacked / portable，均 0.10.0） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | PASS（核心零修改） |
| 体检 | `bash scripts/doctor.sh --deep` | 19 OK / 1 WARN / 0 FAIL（WARN=开发中未提交；提交后重建 UI 复核） |

## 3. 关键验收

- `/` 面板：行首/空白/标点后触发；URL 与 `//` 不触发；命令/技能/智能体三组；`/comp` 命中 `/compact`。
- 插入值：`/command`、`$skill`、`@agent`；保留前后文本与光标；选中后焦点回到输入框。
- IME：composing 期间 Enter 不发送；composition 结束后 Enter 正常发送。
- Provider：Kimi（2 套餐 + API）、MiniMax（套餐 + API）、GLM（2 套餐 + 2 API）、DeepSeek（API）；GLM 套餐 `access.type` 保持 `zhipu-coding-plan-api-key`。
- 连接：正常启动不出现“连接中/正在连接…”；connected 仅为状态点；断线仍显示“重连中 n/m”。
- 滚动：首次加载/发送/切换会话跟随底部；上滚 24px 外暂停并出现“回到底部”；点击后恢复跟随。
- 输入框：1 行起步，8 行封顶，超出内部滚动；发送后回落。

## 4. 自评分

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 9/10 | 三项反馈全部落地；`@` 文件补全明确留到后续 |
| 可验证性 | 9.5/10 | 纯函数/静态渲染/E2E/视觉/桌面多层覆盖 |
| 代码质量 | 8.5/10 | 斜杠逻辑与面板分离；连接状态/滚动均为小模块 |
| 回归安全 | 10/10 | 核心零修改；Web/桌面双形态回归通过 |
| 文档追溯 | 9.5/10 | 审计/计划/Gate/experience/状态齐备 |

## 5. 已知限制

- 内置命令目录依赖 `readWorkspacePresentation`（需要 live session）；连接成功后后台加载，面板首次打开可能短暂显示用户/插件命令。
- 命令目录不随会话切换逐会话刷新；按工作区连接时加载。
- 未实现 `@` 文件/会话补全、图片粘贴、附件；占位符已改为真实能力。
- 未做 Provider 连通性测试入口；启动不探测模型。
- `workspace-config` 的空种子快照被忽略；未来宿主补发非空目录时会增量更新。
- 斜杠面板与 Ctrl+K 命令面板保持两套：前者面向 Agent 命令，后者面向界面操作。
- 会话跟随采用 24px 阈值；极长会话仍依赖现有 tail window，不改变历史加载策略。

## 6. 回滚

- 斜杠面板：移除 `ComposerCommandMenu`/`composerCommands` 与相关样式，输入区恢复纯 textarea。
- Provider 卡片：恢复扁平 `<select>`；`buildNewProviderConfig` 回到硬编码 `api-key`（不推荐）。
- 连接降噪：恢复常驻状态文案与 `loadModels` 串行等待。
- 人体工学：恢复 `rows={2}`、移除 `scrollFollow` 与 IME 判断。
- 所有改动只在 `workbench/apps/dcode-ui` 与工作副本，核心零修改。

## 7. 变更记录

- 2026-12-04：Phase 10 工程完成并落 Gate；300 单测；UX E2E/视觉 52/桌面 4/4/启动/数据/边界/韧性 PASS；版本 0.10.0。
