# Phase 26.2 UI 精细化重构 Gate

> 日期：2026-12-23
> 分支：`phase/26-ui-redesign`
> 结论：实现、回归与独立验收全部通过（`passed=true`）。

## 验收矩阵

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| UI 生产构建 + TypeScript | PASS | `workbench/.work/zcode/apps/dcode-ui/dist/` |
| UI 单测 | PASS，84 文件 / 622 测试 | `artifacts/phase26-ui-refinement/` 验收账本 |
| 完整 UX | PASS，六场景全流程 | `artifacts/phase26-ui-refinement/ux-full-final-pass/e2e-ux.log` |
| 精细化矩阵 | PASS，5 尺寸 × 3 DPR = 15 张 | `artifacts/phase26-ui-refinement/ux-full-final-pass/ui-refinement-matrix.json` |
| 真实会话 smoke | PASS，fps=60 | `artifacts/e2e/phase2-smoke.log` |
| 视觉基线 | PASS，96 张 | `docs/visual-baseline.json` |
| A08 边界 | PASS | `artifacts/phase26-ui-redesign/e2e-a08.log` |
| Lint | PASS，0 error（549 条既有 warning） | 命令输出 |
| 架构检查 | PASS，0 violation | `architecture:check --changed` |
| 桌面 fast 契约/资源/启动 | PASS | 53 项契约、staging、startup 报告 |
| 桌面打包烟测 | PASS | connected、theme、plugins、skills、commands、MCP、重启持久化 |
| 真实 Electron DPI | PASS，1/1.25/1.5 三档 | `artifacts/phase26-ui-refinement/desktop/desktop-ui-refinement.json` |
| 核心边界 | PASS，本阶段未改核心/V4/Server API | `git diff --name-only` |
| 独立验收 | PASS，`passed=true` | `artifacts/phase26-ui-refinement/independent-verification.json` |

## 关键实现

- 统一冷黑紫语义 token、Inter/Segoe UI 字体栈、12–36px 字号体系与 1.75px 线性图标。
- 模式栏 80px；侧栏默认 304px，支持 240–380px 拖动、键盘调整与持久化。
- 搜索上移、归档下沉；工作区/会话操作悬停显示，当前项层级分离。
- 空白会话不再反复生成历史；新建请求按 client 单飞。
- Composer 17/16px 正文/占位、42px 工具栏、42×42px 品牌紫发送/停止按钮。
- Enter 与发送按钮共用连接、快照、运行态与模型可用性守卫。
- 标题栏去重，保留条件性子智能体入口；终端未接入，明确禁用。
- 首页、项目/分支、快速开始与状态栏按设计稿完成尺寸与状态细化。

## 验证方法与边界

- 浏览器矩阵使用 `deviceScaleFactor=1/1.25/1.5`，覆盖 1920×1080、1600×1000、1440×900、1366×768、1280×800。
- Electron 矩阵使用 `--force-device-scale-factor`，验证真实 WebContents 的 DPR、computedStyle、几何与物理截图。
- 125% 下 Windows 产生 1282×802 CSS 视口与 3px 非客户端捕获边缘；布局断言使用 `innerWidth/innerHeight`，无溢出。
- 视觉基线对真实用户名头像做测试期归一化，避免基线随运行机器变化；身份由组件与 UX 测试验证。
- 未使用全局 `zoom` 或页面级 `transform: scale`；仅发送/停止按钮按压使用局部 `scale(0.96)`。

## 已知问题

- 终端能力尚未接入，入口保持禁用并显示原因；对话/工作模式仍按既有产品边界显示未接入说明。
- Lint 的 549 条 warning 来自既有核心/UI 文件，本阶段 0 error。
- 隔离 E2E Server 日志仍会出现既有 `task-index meta_json` 校验警告；完整 UX 最终退出码为 0。

## 首页密度收敛补充验收（2026-12-23）

- 用户反馈首页字体偏大、留白偏多；本阶段将 Code 首页内容列收敛为 820px，标题/Logo/Composer 为 30/64/176px，正文与占位为 15/14px，工具栏与发送按钮为 38px，快速开始卡为 50px，区块间距为 28/8/32px。
- UI 84 文件 / 622 单测、完整 UX、5 尺寸 × 3 DPR、视觉 96、smoke 60fps、类型检查、Lint 0 error、架构 0 violation 通过。
- UX 场景保全回归 11/11 通过；`redesign` 与 `refinement` 的 legacy 哈希按本次几何契约变更同步刷新，其余五段哈希不变。
- 桌面 53 项契约、staging、win-unpacked/portable startup 与 package smoke、真实 Electron 三档 DPI 通过。
- 交付预览包 `artifacts/phase26-home-density/desktop-preview/dcode-0.18.1-portable.exe` 为 211,376,662 bytes，SHA-256 `aa83c3dead3068345284ad4d5194501e958e6d125c59d258178072758b8537cf`；包内 CSS、交付包实跑与正式 release 未覆盖检查通过。
- 独立验收 `passed=true`，证据 `artifacts/phase26-home-density/independent-verification.json`。
- 证据：`artifacts/phase26-home-density/`。

## Phase 26.3 紧凑密度 Gate（2026-12-23）

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| UI 生产构建 + TypeScript | PASS | `workbench/.work/zcode/apps/dcode-ui/dist/` |
| UI 单测 | PASS，84 文件 / 623 测试 | 本轮单测输出 |
| 完整 UX | PASS，六场景 | `artifacts/phase26-ui-refinement/compact-density/ux-full/e2e-ux.log` |
| Composer 严格回归 | PASS，气泡色差≤10、20 行输入精确封顶 280px | `artifacts/phase26-ui-refinement/compact-density/composer-strict/e2e-ux.log` |
| 浏览器分辨率/DPI | PASS，6 尺寸 × 3 DPR = 18 张 | `artifacts/phase26-ui-refinement/compact-density/browser/ui-refinement-matrix.json` |
| 真实 Electron DPI | PASS，1366×768 × 1/1.25/1.5 | `artifacts/phase26-ui-refinement/compact-density/desktop/desktop-ui-refinement.json` |
| 视觉基线 | PASS，96 张 | `docs/visual-baseline.json` |
| 真实会话 smoke | PASS，fps=60 | `artifacts/e2e/phase2-smoke.log` |
| 桌面契约/资源/启动/包烟测 | PASS，53 项契约 | 本轮桌面回归输出 |
| Lint / 架构 / Whitespace | PASS，0 error / 0 violation / clean | 本轮命令输出 |
| 独立验收 | PASS，`passed=true` | `artifacts/phase26-ui-refinement/compact-density/independent-verification.json` |

### 快速开始等宽同行补充验收（2026-12-24）

- 三个按钮由左对齐 flex 改为三等分 grid，桌面端同一行等宽铺满 780px 内容列，左右边缘与内容列一致，间距 8px。
- 390px 窄屏保持单列，按钮宽度与网格一致，间距 10px。
- UI 84 文件 / 623 单测、6 尺寸 × 3 DPR、390px 几何与视觉 96 张通过；证据 `artifacts/phase26-quick-start-distribution/`。

### 缩放审计

- UI 无 `rem` 尺寸、无全局 `zoom`、无页面级 `transform: scale`。
- Electron 启动未设置 `zoomFactor`；`visualViewport.scale=1`、根与应用 `zoom=1`、应用 `transform=none`。
- 2560×1440 已由浏览器矩阵以真实 CSS 视口验证。Electron 窗口在当前显示器工作区下会被 OS 限制为 2496px 宽，因此桌面 DPI 探针固定使用 1366×768，避免把 OS 约束误报为 UI 溢出。

### 0.19.0 发布收尾（2026-12-24）

- 产品构建提交 `2435b96`，annotated tag `phase-26-done` / `v0.19.0`；正式 ZIP、NSIS、portable 与 win-unpacked 已生成。
- 19 项 release 矩阵、83 项 pipeline 契约、桌面七项、打包成品交互与独立验收通过；最终证据 `artifacts/release-0.19.0/verification-final.json`。
- 独立验收发现的运行时资产缓存、验证计划分类、命令解析、无 Provider 引导与测试环境问题均已修复并补回归测试。
