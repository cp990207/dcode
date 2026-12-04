# Phase 11 交接单：Provider 自由配置与桌面主题

> 状态：已收口并合并 `main`；tag `p11-done` / `phase-11-done` / `v0.11.0`。
> 分支：`phase/11-provider`（tag `p11-start`）。
> Gate：[docs/phase-11-gate.md](../docs/phase-11-gate.md)；计划：[plans/phase-11-provider-config.md](../plans/phase-11-provider-config.md)；审计：[docs/research/provider-config-2026-12.md](../docs/research/provider-config-2026-12.md)。

## 1. 根因与修复

**P0 死锁**：没有 Provider → `createSession` 失败 → `open()` 抛错 → 指数退避重连；`connected` 永不发出，而设置页 Provider 数据又被 `connected` 门控，于是模板为空、无法创建第一个 Provider。

- `zcode/connection.ts`：`bootstrapSession()` 捕获会话失败，回滚半成品 `sessionId`，继续完成连接；`ensureSession()` 供配置 Provider 后原地补建；`createSession()` 失败回滚“假会话”。
- `useZCodeSession.ts`：新增 `sessionError` / `retrySession`。
- `App.tsx`：无会话 CTA（配置 Provider / 重试创建会话）；设置页按 `status !== "connecting"` 加载 Provider 数据；设置页不重复显示 CTA。
- `SettingsPanel.tsx`：加载中/空模板提示；不再显示“重启 Server”旧文案。

## 2. 自定义 Provider

- 纯逻辑：`zcode/customProvider.ts`
  - `CUSTOM_PROTOCOLS`：`openai-chat-completions` / `openai-responses` / `anthropic-messages`；
  - `THINKING_PRESETS`：OpenAI effort / reasoning_effort、Anthropic thinking+effort / adaptive、仅开关、自定义；
  - `parseThinkingLevels`：中英文逗号/空白、去重保序；
  - `buildCustomProviderConfig`：只写 `visibility/access/api`，Key 可空；
  - `buildModelConfig`：稀疏模型配置，思考关闭写 `values:["disabled"], map:"{}"`；
  - `validateCustomProvider`：URL、协议、模型 ID 唯一/非空、思考等级、数值。
- 表单：`app/ProviderForms.tsx`
  - `ProviderCreateForm`：常用模板 / 自定义 Provider 分段；模板为空默认自定义；
  - 自定义字段：名称（默认“自定义 Provider”）、协议、Base URL、Key（可留空暂存）、动态模型行；
  - 模型行：ID、思考开关、等级、请求映射预设/自定义 JSON、上下文窗口、最大输出；
  - 提交：`createCustomProvider` 先建 Provider 再逐个 `addPersonalModel(..., useRecommendedConfig=true)`；部分失败保留表单与逐模型错误。
- 渲染映射：`app/providerDraft.ts`（effective config → 表单草稿、预设识别、等级切换）。

## 3. Provider / 模型编辑

- `connection.ts` 新增 RPC 包装：`createCustomProvider`、`addProviderModel`、`saveProviderModel`、`deleteProviderModel`、`setProviderModelEnabled`、`deleteProvider`、`testProviderModel`（30s 超时）。
- `ProviderEditor`：
  - 名称/协议/Base URL/Key（留空保留）；
  - 模型摘要（思考等级/上下文/模板模型/个人模型/不可用）；
  - 测试连接、展开编辑、保存、启停、删除个人模型、添加模型；
  - 删除 Provider 二次确认；空 Key/无模型徽标。
- `providers.ts`：`buildProviderOverlay` 支持协议变更；保留 `zhipu-coding-plan-api-key` access。

## 4. 桌面主题

- `workbench/apps/dcode-desktop/src/themeState.ts`：`readTheme/writeTheme/parseTheme/backgroundForTheme`，容错默认 light。
- `main.ts`：启动前 `nativeTheme.themeSource = readTheme(userData)`；窗口背景按主题；`dcode:set-theme` IPC 校验 sender/主 frame/枚举；`nativeTheme.on("updated")` 更新背景。
- `preload.ts`：`initialTheme`（`--dcode-theme=`）+ `setThemeSource`。
- 渲染进程：`main.tsx` 首帧优先 `initialTheme`、回退 localStorage 并回写；`App.tsx` 主题 effect 上报主进程。

## 5. 验证

```bash
bash scripts/build-dcode-ui.sh
cd workbench/.work/zcode && pnpm --filter @dcode/ui test
cd ../.. && bash scripts/e2e-smoke.sh
bash scripts/e2e-provider.sh
bash scripts/e2e-ux.sh
bash scripts/e2e-resilience.sh
bash scripts/e2e-visual.sh
bash scripts/test-startup.sh
bash scripts/test-data-tools.sh
bash scripts/verify-core-boundary.sh
bash scripts/build-desktop.sh && bash scripts/test-desktop.sh
bash scripts/doctor.sh --deep
```

结果：46 文件 / 331 单测；smoke / `e2e-provider` / UX（连续两次）/ 韧性 / 视觉 52 PASS；桌面 4/4（含 dark 持久化与 empty-profile connected）；启动 5 组、数据 5 组、核心边界 PASS；`doctor --deep` 20 OK / 0 WARN / 0 FAIL（合并后重建 UI 复核）。

## 6. 关键实现备注

- 自定义模型依赖核心内置 `modelMatch: ".*"` 兜底规则补全上下文/工具/输入输出默认值；`useRecommendedConfig=true` 保证稀疏 overlay 合法。
- 空 API Key 的 Provider 可保存但不可执行（`completeApiKeyAccessDataSchema` 要求非空）；UI 明确提示。
- 桌面主题用文件持久化，规避 Server 随机端口导致的 localStorage origin 丢失；preload 通过 `dcode:get-theme` 同步读取当前值，窗口重载后仍一致。
- 表单级 `input` 样式需排除 checkbox；`e2e-provider` 已加尺寸/横向溢出断言。

## 7. 收口步骤

1. 完成桌面重建与 `test-desktop.sh` 四项；回填 Gate 第 2 节。
2. 跑启动/数据/边界/doctor。
3. 更新 `progress/status.md`、`plans/roadmap.md`、`README.md`、`AGENTS.md`、runbook。
4. 提交 `feat(p11): ...`；合并 `main`（`--no-ff`）。
5. 打 annotated tag：`p11-done`、`phase-11-done`、`v0.11.0`。
6. 重建 UI 后 `doctor --deep` 复核。
