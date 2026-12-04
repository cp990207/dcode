# Phase 11 Gate G11：Provider 自由配置与桌面主题（2026-12-04）

> 结论：**全量回归通过；Gate 通过；已合并 `main`；tag `p11-done` / `phase-11-done` / `v0.11.0`**。
> 分支：`phase/11-provider`（基于 `main`，tag `p11-start`）。
> 计划：[plans/phase-11-provider-config.md](../plans/phase-11-provider-config.md)；审计：[docs/research/provider-config-2026-12.md](research/provider-config-2026-12.md)。
> 证据：`artifacts/p11/`（gitignored）、`artifacts/visual/`、`workbench/.work/zcode/apps/dcode-desktop/release/`。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P11-0 | 审计、计划、分支、版本 | ✅ | `p11-start`；`docs/research/provider-config-2026-12.md`；0.11.0 |
| P11-1 | 连接与设置解耦 | ✅ | `bootstrapSession` / `ensureSession` / `sessionError`；无 Provider CTA；设置页去 `connected` 门控 |
| P11-2 | 自定义 Provider | ✅ | 模板/自定义双模式；协议/URL/Key/模型/思考/上下文/输出；`customProvider.ts` + `ProviderForms.tsx` |
| P11-3 | 模型与 Provider 编辑 | ✅ | 名称/协议/URL/Key；模型增删/启停/思考编辑；测试连接；删除 Provider；overlay 保留 access |
| P11-4 | 桌面主题 | ✅ | `nativeTheme` + `theme.json` + `dcode:set-theme` IPC + preload `initialTheme`；窗口背景 |
| P11-5 | 回归、Gate、收口 | ✅ | 331 单测；`e2e-provider`/smoke/UX/韧性/视觉 52 PASS；桌面 4/4；启动 5 组、数据 5 组、核心边界、doctor 20 OK |

## 2. 最终回归

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功（UI 0.11.0） |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 46 文件 / **331 通过** |
| Web 冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| Provider E2E | `bash scripts/e2e-provider.sh` | **PASS**（空数据首连 1.4s；34 模板；自定义端点对话；测试连接成功/失败；模型编辑/增删） |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS（关于页 0.11.0 / Phase 11） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 视觉 | `bash scripts/e2e-visual.sh` | **52 张通过**（±2 AA 容差） |
| 桌面专项 | `bash scripts/test-desktop.sh` | **4/4 PASS**（staging/lifecycle/win-unpacked/portable；dark 持久化 + empty-profile connected） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | PASS（核心零修改） |
| 体检 | `bash scripts/doctor.sh --deep` | 20 OK / 0 WARN / 0 FAIL（合并后重建 UI 复核） |

## 3. 关键验收

**G1 首次启动可用**

- 空数据目录、无任何 Provider：`e2e-provider` 实测 1.4s 进入“已连接”，等待 3s 无重连横幅。
- 主区域出现“还没有可用的模型 Provider”+“配置 Provider”入口；设置页可加载 34 个内置模板（常用卡片 10 张）。
- 会话创建失败不再触发传输层重连；配置 Provider 后 `ensureSession()` 原地补建会话，无需刷新。

**G2 任意端点可配置**

- 自定义表单：名称、协议（OpenAI Chat Completions / OpenAI Responses / Anthropic Messages）、Base URL、API Key（可空暂存）、动态模型列表。
- 模型级：思考开关、等级列表、请求映射预设/自定义、上下文窗口、最大输出 tokens。
- 落盘校验：`provider_config.json` 中协议、Base URL、`personalModelIds`、`reasoningLevel.values`、`contextWindow`、`maxOutputTokens.max` 均符合预期。
- 真实链路：自定义 Provider 指向 mock Anthropic 端点，发送消息收到回复。

**G3 Provider 可维护**

- 测试连接：成功显示“连接成功”；不可达端点显示“连接失败：连接测试超时（30 秒）”。
- 编辑模型思考等级后摘要更新；添加/删除个人模型成功。
- 删除 Provider 二次确认；内置模型无删除入口；coding-plan `access.type` 不会被降级。
- 空 Key 的 Provider 标记“未配置 Key / 不可执行”，文案不再承诺本地端点可直接空 Key 使用。

**G4 桌面外观一致**

- 主进程启动前读取 `theme.json` 并设置 `nativeTheme.themeSource`；`backgroundColor` 按主题取 `#f6f5f2` / `#141517`。
- 渲染进程首帧优先 `window.dcodeDesktop.initialTheme`（preload 通过 `dcode:get-theme` 同步读取主进程当前值，`additionalArguments` 兜底），再回退 localStorage；主题切换经 `dcode:set-theme` 回报主进程，重载后仍一致。
- 打包烟测预置 `theme.json=dark`，断言 `themeSource===uiTheme==="dark"` 且 `shouldUseDarkColors===true`。
- 桌面端随机端口导致 localStorage origin 变化的问题由主进程文件持久化规避。

**G5 回归**

- 核心零修改；所有改动位于 `workbench/apps/dcode-ui`、`workbench/apps/dcode-desktop`、`scripts/`、文档。
- 新增 `scripts/e2e-provider.mjs/.sh`；`e2e-ux` 版本断言更新；桌面打包烟测增加主题断言。

## 4. 自评分

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 9.5/10 | 用户点名四项（URL/Key/模型名/思考/协议）全部落地；额外补齐 Provider 编辑、测试连接、模型增删 |
| 可验证性 | 9.5/10 | 纯函数单测 + 静态渲染 + 空数据 E2E + 落盘断言 + 桌面主题烟测 |
| 代码质量 | 8.5/10 | 连接状态与 Provider 表单拆分；`customProvider/providerDraft` 纯逻辑；剩余 UI 组件较大但边界清晰 |
| 回归安全 | 9.5/10 | 核心零修改；Web/桌面双形态回归；Provider E2E 独立数据目录 |
| 文档追溯 | 9/10 | 审计/计划/Gate/experience/dogfooding 齐备；桌面最终结果待回填 |

## 5. 已知限制

- API Key 仍写入 gitignored 的 `provider_config.json`，未接系统凭据库；UI 不回显 Key。
- 空 Key 仅能保存草稿，Provider 不可执行；核心的完整 schema 要求非空 Key。
- 不支持模型自动发现（无 `GET /models` RPC）、模型显示名、拖拽排序、Provider 导入/导出。
- 协议仅三种（核心枚举）；不支持 Gemini。
- 思考映射预设是常见 wire 格式，特殊网关需用“自定义 JSON/CEL”；保存时由核心编译校验，UI 只做括号预检。
- 自定义模型使用智能推荐 + 稀疏 overlay；如未来核心移除 `modelMatch: ".*"` 兜底，需要改为手写完整配置。
- 原生菜单栏颜色依赖 Electron `nativeTheme` 在 Windows 的行为；未做自绘标题栏。
- 未新增 `provider-custom` 视觉基线：视觉脚本的静态目标无法稳定复现“打开设置→添加→自定义”交互；改由 `e2e-provider` 的功能断言 + 截图与“无横向溢出/复选框尺寸”断言覆盖。视觉基线仍为 52 张。

## 6. 回滚

- Provider 自由配置：隐藏“自定义 Provider”模式，恢复模板唯一入口；`createCustomProvider` 与 `ProviderForms` 可整体移除。
- 连接解耦：恢复 `open()` 中 `createSession` 抛错进入重连（不推荐）；隐藏 CTA。
- 桌面主题：移除 `themeState`/IPC/`initialTheme`，恢复 `nativeTheme` 默认与固定背景色；UI localStorage 仍可用。
- 所有回滚均不涉及 ZCode 核心。

## 7. 变更记录

- 2026-12-04：Phase 11 收口：331 单测；`e2e-provider`/smoke/UX/韧性/视觉 52 PASS；桌面 4/4（dark 持久化 + empty-profile connected）；启动/数据/边界 PASS；doctor 20 OK；合并 `main`，tag `p11-done` / `phase-11-done` / `v0.11.0`。
