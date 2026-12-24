# UX E2E 场景拆分验证（2026-12-22）

## 背景与目标

`scripts/e2e-ux.mjs` 原为 2,278 行单流程，覆盖改版首页、会话/工作区、输入区/模型、设置/状态栏、响应式与性能等历史断言。验证执行器需要按改动面选择 UX 子集，但不能因此削弱默认回归。

本次只重构测试装置：产品代码、ZCode 核心、Server API 与既有业务断言均不变。

## 场景边界审计

原流程是一条强顺序状态链，不能直接按注释切成五个完全独立模块：

- `redesign` 自带首页与连接前置断言，边界清晰。
- `workspace` 的会话/思考历史与归档/工作区管理被 `composer-model` 隔开；强行合并会移动历史顺序，强行拆散又会丢失 `sessionTitle` 等上下文。
- `composer-model` 需要一条已完成会话，才能检查用户气泡、会话标题与模型切换。
- `panels-statusbar` 主要是视觉夹具，但计划审批依赖 mock 的一次性状态。
- `responsive-perf` 需要可用 composer/statusbar，后面的长会话与工具夹具可独立导航。

因此采用“用户可见场景 + 保序执行阶段”的低风险模型，不重排原始断言。

## 拆分结构

公共 harness 仍由 `scripts/e2e-ux.mjs` 持有：独立 mock Server、ZCode Server、浏览器启动、几何/披露断言 helper、日志与清理生命周期。纯数据 `mockProviderConfig` 抽到 `scripts/e2e-ux/fixtures.mjs`，入口最终为 764 行，低于 800 行硬限制。

`scripts/e2e-ux/planner.mjs` 定义五个场景及六个保序阶段：

| 场景 | 执行阶段 | 说明 |
| --- | --- | --- |
| `redesign` | `redesign` | 首页、三模式草稿、命令中心、首页响应式 |
| `workspace` | `workspace-session` → `workspace-management` | 会话/思考/工具历史；归档恢复与多工作区 |
| `composer-model` | `composer-model` | 输入区、斜杠命令、IME、模型菜单 |
| `panels-statusbar` | `panels-statusbar` | 设置、浮层、模式/计划审批、状态栏 |
| `responsive-perf` | `responsive-perf` | 窄屏抽屉、状态栏几何、长会话、工具运行态 |

`FULL_UX_FLOW` 固定为原始顺序：

```text
redesign
workspace-session
composer-model
workspace-management
panels-statusbar
responsive-perf
```

场景选择只决定集合，planner 始终按 `FULL_UX_FLOW` 过滤输出，因此反序输入或 `workspace+composer-model` 都不会改变历史依赖顺序。

## CLI 与 reset 语义

支持：

```bash
bash scripts/e2e-ux.sh --list-scenarios
bash scripts/e2e-ux.sh --scenario redesign
bash scripts/e2e-ux.sh --scenario workspace,composer-model
bash scripts/e2e-ux.sh --scenario responsive-perf --scenario panels-statusbar
bash scripts/e2e-ux.sh --scenario all
```

- 不传 `--scenario` 与 `--scenario all` 等价，均执行完整 `FULL_UX_FLOW`。
- `--scenario` 可重复，也可逗号分隔；重复阶段去重。
- `--list-scenarios` 在启动 mock/Server/browser 前输出场景清单。
- `verification-plan.mjs` 已按改动文件映射场景：HomeView/ModeRail → `redesign`，Sidebar/workspace/session → `workspace`，Composer/Provider/model → `composer-model`，Settings/Statusbar/Context → `panels-statusbar`，CSS/layout/responsive → `responsive-perf`；App.tsx 或 UX harness 变化仍执行 full。
- 每次进程运行仍只启动一对独立 mock Server + ZCode Server，并在 `finally` 中统一清理。
- 每个阶段开始前关闭旧 page/context，创建新 browser context，等待 connected 与 session ready，再用 `Ctrl+N` 创建新会话。新 context 清空 UI localStorage，新会话避免继承上一阶段的 active session。
- `composer-model` 与 `workspace-management` 显式调用 `prepareCompletedSession`，发送一条带场景唯一标签的 mock 消息并等待回复/标题，保证可单独执行且归档标题不重复。
- `workspace-management` 在准备会话后调用 `archiveOtherSessions`，通过真实 UI 归档其他正常会话，确保原有“归档当前会话后自动切换到新会话”和“归档列表唯一一条”断言仍在同一语义下成立。
- mock 的一次性计划审批状态只由 `panels-statusbar` 使用；场景去重避免同一进程重复触发。

## 断言保护

拆分时原流程代码块仅改变所在文件与缩进，没有改写条件、阈值或错误文案。`scripts/e2e-ux/legacy-flow.json` 记录六段原始行号、行数与 SHA-256；契约测试读取模块中的 `BEGIN/END LEGACY` 标记，按“去行首空白 + LF 连接”重新计算哈希。

2026-12-23 首页密度收敛按用户意图更新 `redesign` 与 `refinement` 的首页几何期望，并新增内容列宽高和区块间距断言；`legacy-flow.json` 同步刷新这两段哈希。其余五个阶段哈希保持不变，业务流程与交互断言未删除或跳过。

新增 reset/setup 位于标记外，不参与 legacy 哈希；任何阶段内既有断言或流程代码被删除、修改都会使契约测试失败。

## 验证

已执行：

- `node --test scripts/test-ux-scenarios.test.mjs`：11/11 通过。
- Oxlint 定向检查 `scripts/e2e-ux.mjs scripts/e2e-ux scripts/test-ux-scenarios.test.mjs`：0 warning / 0 error。
- `node --check` 覆盖入口、planner、六个阶段与测试文件：通过。
- Git Bash `bash -n scripts/e2e-ux.sh`：通过；`bash scripts/e2e-ux.sh --list-scenarios` 实际透传并输出五个场景。
- `node scripts/e2e-ux.mjs --scenario redesign`：通过。
- `node scripts/e2e-ux.mjs --scenario redesign,composer-model`：通过，验证逗号选择、context reset 与自建会话。
- `node scripts/e2e-ux.mjs --scenario all`：通过（退出码 0）；日志确认六个阶段均按 `FULL_UX_FLOW` 顺序开始/完成，最终 `PASS：dcode UX E2E 全部通过`，证据 `artifacts/p5/ux-e2e/e2e-ux.log`。
- 首次 full 曾暴露 `workspace-management` 归档当前会话后选中旧会话，导致原有“自动切换到新会话”断言超时；修复为显式归档其他正常会话 + 唯一准备会话标题，未修改 legacy 断言，复跑 full 通过。

## 风险与后续

- **Server 会话数据仍在一个进程内共享**：reset 隔离的是浏览器 UI 状态与 active session，不删除 Server 历史会话；现有断言均作用于当前会话或视觉夹具，combined 与 full 运行用于验证没有串扰。
- **mock 一次性状态不是通用 reset**：当前只有计划审批使用该状态，且每进程只执行一次；未来若新增一次性 mock 分支，应同步扩展显式 reset。
- **完整 full 运行比单场景慢**：默认行为保持不变；验证执行器可在改动面明确时选择子集，但发布/合并门控仍应使用 `all`。
- **legacy 哈希保护流程文本而非语义**：若未来有意调整断言，必须重新审计并更新 manifest，不能把它当作自动批准。
