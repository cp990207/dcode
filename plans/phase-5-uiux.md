# Phase 5：UI/UX 质感升级

> 起点：`phase/4-stability`（P4 工程完成，dogfooding 至 2026-12-17）。
> 分支：`phase/5-uiux`；审计：[docs/research/uiux-audit-2026-12.md](../docs/research/uiux-audit-2026-12.md)。
> 目标：修复侧边栏/设置页的交互债，把“能用”提升到“愿意每天用”；不改 ZCode 核心，保留现有配色。
> 原则：每个增量独立可验证、有证据、有提交、可回滚；每步完成后自评价并记录。

## 1. 范围与不变量

**做**

- 侧边栏：工作区树、工作区创建/切换、会话嵌套、当前会话可归档、状态点、hover/键盘/右键三条操作路径。
- 设置：独立页面 + 左侧二级导航；Provider 列表/编辑/添加；关于/诊断分区。
- 视觉：SVG 图标、统一控件尺寸/圆角/边框/阴影、顶栏与输入区层级、响应式。
- 交互：确认对话框、toast、右键菜单、tooltip/快捷键提示、空态。
- 测试：新增纯逻辑单测 + E2E UX 场景；更新视觉基线。

**不做**

- 不改 `references/`、`.work/zcode` 核心源码；不新增 Server API。
- 不复制 DSH 源码/样式资产；只参考交互。
- 不改变色相与品牌基调；不引入大型 UI 依赖。
- 不承诺多工作区同时保持订阅（同一时刻一个活动工作区）。

## 2. 任务拆分

### P5-0 审计与计划

| ID | 任务 | 验收 | 验证/证据 | 提交 |
| --- | --- | --- | --- | --- |
| P5-0.1 | 现状审计 | 问题台账 UX-001…016；截图 4 张；DSH/Cursor 结论 | `docs/research/uiux-audit-2026-12.md`；`artifacts/ux-audit-2026-12/` | `docs(p5): audit sidebar and settings ux` |
| P5-0.2 | 本计划 + 分支/标签 | 任务、验收、证据、回滚齐全 | 本文件；tag `p5-start` | `docs(p5): plan uiux upgrade` |

### P5-1 侧边栏与工作区

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P5-1.1 | 工作区模型 | 纯函数：默认工作区合并、添加/删除/重命名、活动路径校验、localStorage 读写；单测覆盖非法 JSON/重复路径/默认项保护 | `src/zcode/workspaces.test.ts` | 删除模块与测试 |
| P5-1.2 | 连接切换与生命周期 | 客户端支持切换 workspace、校验目录、关闭旧 WebSocket；重连不串会话；单测/集成探测 | `connection.ts`；`workspace-probe` 证据写入 `artifacts/p5/` | revert 单提交 |
| P5-1.3 | 侧栏树 | 工作区可折叠；会话嵌套；工作区行有“新建会话/更多”；添加工作区对话框；搜索/归档入口；窄屏抽屉保持 | 组件测试 + 浏览器手测截图 | 回退 `Sidebar.tsx` 与调用点 |
| P5-1.4 | 归档与状态 | 当前会话 hover/菜单均可归档；空闲直接归档并切到下一会话/新建；运行中先确认并请求停止；状态点展示运行/等待/失败；归档可恢复 | 单测 + E2E `ux-sidebar` | 回退归档逻辑与状态点 |

### P5-2 设置页

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P5-2.1 | 设置外壳 | 独立页头“设置”；左侧导航（模型/关于/诊断）；右侧独立滚动；设置页隐藏会话 tabs；≤768px 横向导航 | 组件测试 + 截图 | 回退 `SettingsView` |
| P5-2.2 | Provider 信息架构 | 搜索/过滤；列表改为分隔行；状态徽标；编辑折叠；添加表单收进“添加 Provider”面板；窄屏单列 | 单测 + 手测 | 回退 provider 区块 |
| P5-2.3 | 关于/诊断 | 关于用 definition list；诊断工具栏 + 事件预览/空态；复制/下载/清空保持 | 现有测试 + 手测 | 回退面板 |

### P5-3 视觉系统

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P5-3.1 | 图标与控件原语 | 新增 SVG `Icon`（16px，currentColor）；替换文字符号；按钮/输入统一高度与 focus ring；无布局跳动 | 单测（icon name 映射）+ 截图 | 回退 `Icon.tsx` 与替换 |
| P5-3.2 | 布局/token | 侧栏 276px（可折叠）；行高 32；选中弱填充；顶栏 52px；输入区 12px 圆角；统一 0.5/1px 边框与两级阴影 | 视觉截图 light/dark | 回退 CSS 段 |
| P5-3.3 | 响应式与视觉基线 | ≤900 抽屉、≤640 顶栏/设置导航；视觉基线 `--update` 后 24 张零差异 | `e2e-visual.sh` + `docs/visual-baseline.json` | 回退基线提交 |

### P5-4 交互细节

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P5-4.1 | 菜单/确认/toast | 会话与工作区右键菜单；Esc/外点关闭；焦点返回；归档/移除工作区确认；复制/归档/重命名 toast | 组件测试 + E2E | 回退组件 |
| P5-4.2 | 键盘与可达性 | hover 操作支持 `focus-within`；`(hover:none)` 常显；`aria-expanded/current/label`；命令面板新增工作区/设置分区/折叠侧栏命令 | 单测 + E2E + 手测 Tab | 回退命令与 CSS |

### P5-5 回归与收口

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P5-5.1 | E2E UX 场景 | 覆盖：当前会话归档、归档后切换、工作区添加/切换/移除、设置导航、右键菜单、窄屏抽屉 | `scripts/e2e-ux.sh` + 证据 | 回退脚本 |
| P5-5.2 | 全量回归 | 单测/构建/smoke/resilience/visual/startup/data/core boundary/doctor 全绿 | `artifacts/p5/final-regression.txt` | 逐项修复 |
| P5-5.3 | 文档与收口 | 更新 status/roadmap/AGENTS/experience；自评价；合并回 `phase/4-stability`；tag `p5-done` | git log/tag；状态文档 | 保留分支 |

## 3. 验收标准（G5）

- [ ] 当前会话在 hover、键盘 focus、右键菜单中都能归档；归档空闲会话后自动切到下一会话或新建，不悬空。
- [ ] 工作区可展开/折叠；可添加（路径校验）、切换、重命名、移除；每个工作区可新建会话；刷新后注册表与活动工作区恢复。
- [ ] 侧栏会话行展示状态点/等待标签；运行中归档有确认并请求停止。
- [ ] 设置页有独立页头与左侧导航；模型/关于/诊断分区可达；≤768px 导航横向；设置页不再显示会话 tabs。
- [ ] 文字符号全部替换为 SVG 图标；控件高度/圆角/边框/focus ring 统一；触屏常显操作。
- [ ] 视觉基线更新后连续两次零差异；单测/构建/smoke/resilience/startup/data/core boundary/doctor 全绿。
- [ ] 文档、状态、经验、证据同步；无密钥/构建产物入库。

## 4. 测试矩阵

| 层 | 命令 | 覆盖 |
| --- | --- | --- |
| 纯逻辑 | `pnpm --filter @dcode/ui test` | workspace 注册表、会话状态、命令、图标映射 |
| 构建 | `bash scripts/build-dcode-ui.sh` | 类型/打包/version.json |
| 功能 E2E | `bash scripts/e2e-smoke.sh` | 既有主流程不回归 |
| UX E2E | `bash scripts/e2e-ux.sh`（新增） | 侧栏归档/工作区/设置/右键/窄屏 |
| 韧性 | `bash scripts/e2e-resilience.sh` | 崩溃兜底/重连/历史恢复 |
| 视觉 | `bash scripts/e2e-visual.sh` | 24 张基线 |
| 启动/数据/边界 | `test-startup.sh` / `test-data-tools.sh` / `verify-core-boundary.sh` / `doctor.sh --deep` | 运行环境不回归 |

## 5. 证据与版本控制

- 代码提交：`feat(p5-1): ...`、`feat(p5-2): ...`、`style(p5-3): ...`、`test(p5-5): ...`；每个增量一个提交。
- 文档提交：`docs(p5): ...`；状态更新与代码分开。
- 证据目录：`artifacts/p5/<increment>/`（gitignored），至少包含命令、时间、结果、截图路径。
- 标签：`p5-start`（计划）、`p5-sidebar`、`p5-settings`、`p5-visual`、`p5-feature-complete`、`p5-done`（G5）。
- 失败回滚：每个增量独立提交；优先 `git revert <commit>`；不跨增量混合改动。

## 6. 进度

| 增量 | 状态 | 提交 | 证据 |
| --- | --- | --- | --- |
| P5-0.1 审计 | ✅ 2026-12-03 | 5c15b95 | `docs/research/uiux-audit-2026-12.md`；4 张截图 |
| P5-0.2 计划 | ✅ 2026-12-03 | 5c15b95 | 本文件 |
| P5-1.1 工作区模型 | ✅ 2026-12-03 | 49a7187 | `workspaces.test.ts` 10 通过；`artifacts/p5/p5-1-1-workspaces.txt` |
| P5-1.2 连接切换 | ✅ 2026-12-03 | 1a61d37 | `ensureWorkspace` + 第二工作区连接探测通过；`artifacts/p5/p5-1-2-workspace-switch.txt` |
| P5-1.3 侧栏树 | ✅ 2026-12-03 | fb31c0f | 工作区树/添加/切换/移除/持久化；`artifacts/p5/p5-1-3-sidebar.txt`、`p5-1-3-sidebar-tree.png` |
| P5-1.4 归档/状态 | ✅ 2026-12-03 | fb31c0f | 当前会话归档→自动切换；恢复；状态点；204 单测 + smoke PASS；同上证据 |
| P5-2.1 设置外壳 | ✅ 2026-12-03 | 6b3e1ac | 独立页头/左导航/独立滚动/≤768 横向导航；`p5-2-settings*.png` |
| P5-2.2 Provider IA | ✅ 2026-12-03 | 6b3e1ac | 搜索/分隔行/状态点/展开详情/添加面板；provider filter 单测；`p5-2-provider-detail.png`、`p5-2-add-provider.png` |
| P5-2.3 关于/诊断 | ✅ 2026-12-03 | 6b3e1ac | 关于 definition list；诊断工具栏 + 事件预览/空态；`p5-2-about.png`、`p5-2-diagnostics.png` |
| P5-3.1 图标/控件 | ✅ 2026-12-03 | 065fc46 | 文字符号全部替换 SVG；控件/focus ring 统一；`p5-3-chat-light.png`、`p5-3-chat-dark.png` |
| P5-3.2 布局/token | ✅ 2026-12-03 | 065fc46 | 276px 侧栏、52px 顶栏、880px 输入区、hairline 边框与两级阴影；明暗截图 |
| P5-3.3 响应式/基线 | ✅ 2026-12-03 | 065fc46 | 768px 布局修复；视觉基线 `--update` 后 24 张连续零差异 |
| P5-4.1 菜单/确认/toast | ✅ 2026-12-03 | 065fc46 | 会话/工作区右键菜单、Esc/外点、焦点、复制/归档/重命名 toast；`p5-4-context-menu.png` |
| P5-4.2 键盘/可达性 | ✅ 2026-12-03 | 065fc46 | 行 Enter/Space/F2、Shift+F10 菜单、focus-within 操作、Ctrl+B/Ctrl+,、工作区命令；smoke PASS |
| P5-5.1 UX E2E | ✅ 2026-12-03 | bded4ec | `scripts/e2e-ux.sh` PASS；`artifacts/p5/ux-e2e/` |
| P5-5.2 全量回归 | ✅ 2026-12-03 | 本次 docs 提交 | 10/10 PASS；205 单测；视觉 24 零差异；`artifacts/p5/final-regression-2026-12-03.txt` |
| P5-5.3 收口 | ✅ 2026-12-03 | 本次 docs 提交 | 合并回 `phase/4-stability`；tag `p5-done`；G5：[docs/phase-5-gate.md](../docs/phase-5-gate.md) |

## 7. 自评价模板（每个增量完成后追加）

- 做成了什么：
- 证据：
- 与计划的偏差：
- 还欠什么/风险：
- 下一步：

### P5-1.1 工作区模型（2026-12-03）

- 做成了什么：路径归一化/比较、Server 工作区合并、添加/删除/重命名/活动选择、持久化容错；默认工作区不可删。
- 证据：`src/zcode/workspaces.ts`；10 个单测通过（`artifacts/p5/p5-1-1-workspaces.txt`）。
- 与计划的偏差：无。
- 还欠什么/风险：尚未接入连接与 UI；路径存在性校验在 P5-1.2 通过 `projectService` 完成。
- 下一步：P5-1.2 客户端切换工作区、校验目录、关闭旧连接。

### P5-1.2 连接切换与生命周期（2026-12-03）

- 做成了什么：客户端记住当前 workspace；`ensureWorkspace` 通过 `projectService` 校验目录；旧 WebSocket 在重连/切换/关闭时显式关闭；hook 根据活动 workspace 重建连接并持久化注册表。
- 证据：`connection.ts`、`useZCodeSession.ts`；第二工作区探测 `first:connected → first:closed → second:connected → second:closed`（`artifacts/p5/p5-1-2-workspace-switch.txt`）。
- 与计划的偏差：切换采用“重建客户端”而非客户端内 `switchWorkspace`，实现更简单且保证旧订阅清理。
- 还欠什么/风险：UI 尚未使用；切换失败的错误展示在 P5-1.3 对话框处理。
- 下一步：P5-1.3 侧栏树与添加工作区对话框。

### P5-1.3 / P5-1.4 侧栏树与归档闭环（2026-12-03）

- 做成了什么：工作区树（折叠/展开、默认标签、新建会话、菜单、添加/重命名/移除）、会话单行列表（状态点、hover/focus 操作、当前会话归档/重命名常显）、已归档分组与恢复、添加工作区对话框、移除确认；当前会话归档后自动切到下一会话或新建。
- 证据：`artifacts/p5/p5-1-3-sidebar.txt`（手测闭环）、`p5-1-3-sidebar-tree.png`；204 单测；`e2e-smoke.sh` PASS（修正新建会话 locator 冲突）。
- 与计划的偏差：P5-1.3 与 P5-1.4 共用同一组件，合并为一个提交；`Icon`/`ConfirmDialog`/部分视觉 token 提前落地（原属 P5-3.1/P5-4.1）。
- 还欠什么/风险：归档空白新会话后未出现在已归档列表（核心 task 元数据尚未落盘，已记录为观察项）；工作区重命名对默认工作区刷新后会被 server label 覆盖（待 P5-4 决策）；右键菜单/Toast 尚未做。
- 下一步：P5-2 设置页信息架构。

### P5-2 设置页信息架构（2026-12-03）

- 做成了什么：设置从会话长滚动页抽成独立页面（`SettingsPanel.tsx`）；左侧“模型与 Provider / 关于 / 诊断”导航；设置页隐藏会话 tabs 与状态栏；Provider 搜索、分隔行、状态点、展开详情、内联更新 Key、添加面板；关于用定义列表；诊断增加事件预览与空态。
- 证据：`artifacts/p5/p5-2-settings.png`、`p5-2-provider-detail.png`、`p5-2-add-provider.png`、`p5-2-about.png`、`p5-2-diagnostics.png`、`p5-2-settings-768.png`；205 单测；`provider filter` 新增单测。
- 与计划的偏差：无；修复了 Phase 5 侧栏宽度覆盖 ≤900px 单列断点的问题（设置页 768px 曾只剩 276px 宽）。
- 还欠什么/风险：设置分区记忆用 localStorage；添加 Provider 的 Base URL 覆盖仍依赖模板 API 类型；未做设置页搜索全局跳转。
- 下一步：P5-3 视觉系统统一（图标替换、顶栏/输入区、token 与基线）。

### P5-3 / P5-4 视觉系统与交互细节（2026-12-03）

- 做成了什么：全部文字符号替换为 SVG（顶栏、轮次/工具折叠、关闭、发送/停止、复制/下载/清空）；顶栏 52px 并右置视图 tabs；输入区 880px/14px 圆角/accent 发送按钮；侧栏/工具卡/子 Agent 卡改用 hairline 边框与统一表面；会话与工作区右键菜单（Shift+F10 可达）、确认对话框、toast（成功/失败 tone、剪贴板 fallback）；Ctrl+B、Ctrl+,、命令面板工作区/侧栏命令；设置页“返回对话”。
- 证据：`artifacts/p5/p5-3-chat-light.png`、`p5-3-chat-dark.png`、`p5-4-context-menu.png`；205 单测；`e2e-smoke.sh` PASS。
- 与计划的偏差：P5-3 与 P5-4 共用 App/CSS，合并为一个提交；视觉基线更新留到 P5-5 前一次性执行。
- 还欠什么/风险：右键菜单未支持子菜单/多选；toast 固定顶部，可能与内容重叠 2.6s；视觉基线待 `--update` 并人工审阅。
- 下一步：视觉基线更新 + UX E2E + 全量回归。

### P5-5 回归与收口（2026-12-03）

- 做成了什么：新增隔离 UX E2E（当前会话归档→自动切换→恢复、工作区添加/切换/移除、右键菜单、设置导航/返回、Ctrl+B、窄屏抽屉）；修复设置改版后的 smoke/resilience 选择器；修复启动自测在主实例占用 3030 时的端口隔离问题；视觉基线重生成并连续两次零差异。
- 证据：`artifacts/p5/final-regression-2026-12-03.txt`（10/10 PASS，205 单测）；`artifacts/p5/ux-e2e/`（`archived.png`、`workspace-two.png`、`context-menu.png`、`final.png`、`e2e-ux.log`）；`docs/visual-baseline.json`。
- 与计划的偏差：UX E2E 以独立 `scripts/e2e-ux.sh` 落地；最终全量回归 10 项（比原计划多 UX 一项，少重复的升级演练）。
- 还欠什么/风险：G4 时间门控未满足；Phase 5 已收口并随 Phase 4–7 整合进 `main`（`phase-4-rc`）；空会话归档索引观察项仍开放。
- 下一步：已完成 `p5-done` 与 `main` 整合；2026-12-17 后做 G4 最终回归。
