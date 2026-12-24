# Phase 26.2 UI 精细化重构计划

> 日期：2026-12-23
> 分支：`phase/26-ui-redesign`
> 目标：在 Phase 26 三栏改版基础上，按用户原始设计稿与当前运行截图建立统一视觉规范，重点解决字体偏小、侧栏拥挤、输入框主操作不明确和细节状态不一致。
> 状态：实现、回归与独立验收全部通过（`passed=true`）。

## 范围与约束

- 保留 Code / 对话 / 工作三模式、三栏外壳、现有业务逻辑、真实模型/权限/状态数据。
- 不修改 ZCode 核心、V4 协议、Server API、模型配置和权限机制。
- 不使用全局 `zoom` 或页面级 `transform: scale`。
- 不引入虚假用户、模型、连接、上下文或 Git 数据。
- 以 1600 × 1000 CSS 逻辑像素为主要验收基准，并覆盖 1920 × 1080、1440 × 900、1366 × 768、1280 × 800。
- 100% / 125% / 150% 缩放使用 Electron `--force-device-scale-factor` 与浏览器 `deviceScaleFactor` 两层验证。

## 实施步骤

1. **基线审计**：读取主题变量、字体、DPI、导入顺序和真实 computedStyle；保存修改前截图与几何读数。
2. **视觉规范**：统一冷黑紫色彩、Inter/Segoe UI 字体栈、字号/图标/圆角/间距 token 和 150ms 状态过渡。
3. **导航与侧栏**：模式栏 80px、真实用户名首字母/中性回退、齿轮设置；侧栏 304px 可拖动 240–380px，搜索上移，归档下沉，操作按钮悬停显示。
4. **输入框**：180–196px 高度、17/16px 正文/占位、42px 工具栏、42×42px 品牌紫发送/停止按钮，补齐禁用与执行态。
5. **首页与外壳**：36px 标题、84px Logo、920px 内容列、14px 项目/分支行、56px 快速开始卡、34px 状态栏、52px 简化标题栏。
6. **交互与响应式**：统一 Hover / Active / Focus / Disabled，验证侧栏拖动、键盘调整、窄屏抽屉和内部滚动。
7. **实际验证**：生产构建、单测、完整 UX、smoke、视觉基线、五尺寸三 DPI 矩阵、桌面快速回归。
8. **独立验收**：全新验证者只读复跑高风险命令、检查断言未弱化、截图/JSON 证据和核心边界。

## 验收标准（AC）

| ID | 命令 / 检查 | 期望 |
| --- | --- | --- |
| AC-01 | `bash scripts/build-dcode-ui.sh` | exit 0，生成最新 UI dist |
| AC-02 | `pnpm --filter @dcode/ui test`（`workbench/.work/zcode`） | 全部通过，文件/测试数不少于 82/597 |
| AC-03 | `bash scripts/e2e-ux.sh` | full UX exit 0，原业务场景无回归 |
| AC-04 | `bash scripts/e2e-ui-refinement.sh` | 五尺寸 × 三 DPI 均无页面横向溢出、控件越界、异常字号/图标；输出 JSON 与 15 张截图 |
| AC-05 | `bash scripts/e2e-smoke.sh` | exit 0，真实会话 smoke PASS |
| AC-06 | `bash scripts/e2e-visual.sh --update` 后 `bash scripts/e2e-visual.sh` | 基线更新后 exit 0，既有目标全部通过 |
| AC-07 | `bash scripts/test-desktop.sh --fast`（先 `bash scripts/build-desktop.sh`） | 桌面快速回归通过，实际 Electron DPI 证据存在 |
| AC-08 | `git diff --check` | exit 0 |
| AC-09 | 独立验收者真实命令 + JSON | `passed=true`，evidence 非空，未修改测试断言/跳过用例 |
| AC-10 | 核心边界检查 | ZCode 核心、V4、Server API 无本阶段修改 |

## 风险与回退

- 侧栏拖动新增持久化状态：使用独立 storage key，旧布局读取失败时回退 304px。
- 搜索/归档位置变化会影响旧 E2E 选择器：只更新与信息架构直接相关的断言，不删除原业务覆盖。
- 标题栏移除重复模型/连接文案：连接断言迁移到状态栏，模型仍保留在输入框。
- 桌面 DPI 验证需要隔离 userData 与远程调试端口，避免干扰用户正在运行的实例。

## 实施记录

- 新增完整语义 token，并将旧变量在深色主题中重新映射，避免 `styles-modern.css` 高优先级别名覆盖新规范。
- 模式栏固定 80px、图标 24px、设置齿轮与真实 Server 用户名首字母；无身份数据时使用中性图标。
- 侧栏默认 304px，支持 240–380px 拖动/键盘调整与持久化；搜索上移、归档下沉、操作按钮悬停显示。
- 空白首页连续点击新建不再创建会话；真实发送前不生成“新会话”历史；新建请求按 client 单飞。
- Composer 正文/占位调整为 17/16px，工具栏 42px，发送/停止按钮 42×42px；Enter 与按钮共用发送就绪守卫。
- 标题栏保留条件性子智能体入口，移除重复模型/连接文案；未接入终端明确禁用。
- 新增 `refinement` UX 场景与真实 Electron DPI 探针，证据位于 `artifacts/phase26-ui-refinement/`。
- 交付后反馈：首页 Composer 工具栏下缘留白由 22px 收紧为 12px，工具栏在 196px 总高内再下移约 10px；refinement 新增 13px 边框盒下缘断言。
- 首页密度收敛（2026-12-23）：按用户反馈将内容列 920px 收敛为 820px，标题/Logo/Composer 调整为 30px/64px/176px，正文与占位 15/14px，工具栏与发送按钮 38px，快速开始卡 50px；区块间距收紧为 28/8/32px。refinement 新增内容列宽高、字号与区块间距断言，redesign 与 Electron DPI 探针同步更新。

## Phase 26.3 紧凑密度重构（2026-12-23）

### 目标与约束

- 在不使用全局 `zoom` 或页面级 `transform: scale` 的前提下，将视觉尺寸收敛约 15%–20%。
- 保留 Code / 对话 / 工作三模式、三栏外壳、侧栏拖动、输入法/发送/审批/工具/状态栏等现有业务能力。
- 保留用户主动执行的 Electron 放大/缩小/重置命令；启动时不设置 `zoomFactor`，系统 DPI 由 Chromium 处理。

### 实施

- 根字号 13px、正文 14px、侧栏 13px、辅助 12px、状态/时间 11px；品牌 18px/600、欢迎标题 24px/500。
- 模式栏 60px、Logo 28px、主导航 19px、导航项 52px、头像 28px；侧栏默认 240px，拖动范围 200–360px。
- 顶栏 42px、底栏 24px、首页内容列 780px、Logo/标题/Composer 40/24/120px、工具栏 28px、发送 32px、快捷项 32px。
- 暗色变量对齐 `#0D0E11/#121318/#191B22/#1E2028/#242331`、`#E4E4E7/#A1A1AA/#858791` 与 `#A78BFA`。
- 会话时间使用 `HH:mm` / `MM-DD`，完整标题与时间通过 `title` 提示；更多操作继续仅在 hover/focus 显示。

### 验收

- UI 84 文件 / 623 单测、TypeScript 与生产构建通过。
- 完整 UX 六场景通过；浏览器 6 尺寸 × 3 DPR = 18 张，包含要求的四档分辨率。
- 视觉基线更新后 96 张通过；真实会话 smoke 60fps。
- 桌面 53 项契约、staging、win-unpacked startup/package 与 Electron 1366×768 三档 DPI 通过。
- Lint 0 error（549 条既有 warning）、架构 0 violation、`git diff --check` 通过。
