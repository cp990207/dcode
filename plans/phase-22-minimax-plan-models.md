# Phase 22：MiniMax 套餐新模型（DeepSeek）适配（2026-12-17）

> 调研：[docs/research/minimax-plan-model-catalog-2026-12-17.md](../docs/research/minimax-plan-model-catalog-2026-12-17.md)
> 目标：让 dcode 用户能用上 MiniMax M Plan 已开放、但 ZCode 内置 Provider 配置尚未收录的模型（`DeepSeek-Flash`，按量端点另有 `MiniMax-M4-Highspeed`），且不修改 ZCode 核心。

## 0. 范围与非目标

**范围内**

- dcode UI 侧「套餐模型目录」：按 `templateId` 维护厂商声明的模型与真实参数。
- 创建 Provider 时按目录补齐新模型（默认勾选，可关闭）。
- Provider 编辑器「套餐新模型」区块：逐个添加 / 全部添加。
- `createProvider` 透出 `providerId`，让新模型写进刚建好的 Provider。
- 思考档位标签补 `xhigh`；相关样式与单测。

**非目标**

- 不修改 ZCode Agent 核心、`config/provider/zcode-builtin.json`、V4 协议或 Server API。
- 不静默改写用户已有的个人配置；补齐动作一律显式触发（勾选或点击）。
- 不把生成类模型（`H3`、`H3 Image`）纳入对话链路。
- 不承诺目录里的 id 一定被厂商端点接受；以连接测试为准。

## 1. 任务拆分

### P22-0 调研与约束确认 ✅

- [x] 核实用户个人 Provider 配置（仅 `minimax-m-plan-cn`，无个人模型）。
- [x] 核实内置配置版本：运行时 revision 52，`minimax-m-plan-cn` 无 DeepSeek。
- [x] 确认核心边界 Gate 与上游整份覆盖，排除「改内置配置」路线。
- [x] 确认核心 `addPersonalModel` 的语义与解析顺序。
- [x] 采集 MiniMax 官方模型矩阵与 `model` 枚举。

### P22-1 套餐模型目录 ✅

- [x] 新增 `workbench/apps/dcode-ui/src/zcode/planModelCatalog.ts`：
  - `PlanModelEntry`（id、标题、说明、上下文、输出上限、思考档位、请求映射）；
  - `PLAN_MODEL_CATALOG`：`minimax-m-plan-cn` → `DeepSeek-Flash`；`minimax` → `DeepSeek-Flash` + `MiniMax-M4-Highspeed`；
  - `planModelCatalogFor` / `missingPlanModels`（大小写不敏感去重）/ `planModelConfig` / `planModelSummary`。
- [x] 新增 `planModelCatalog.test.ts`（5 例）。

### P22-2 UI 落点 ✅

- [x] 创建表单：模板摘要展示套餐新模型 + 「同时添加套餐新模型（N）」勾选；创建后逐个写入，失败不连累其余。
- [x] Provider 编辑器：「套餐新模型」区块，逐个「添加」与「全部添加」；已有成员自动隐藏。
- [x] `connection.ts` / `useZCodeSession.ts` / `SettingsPanel.tsx`：`createProvider` 透出 `providerId`。
- [x] `modelLabel.ts`：补 `xhigh → 极高`。
- [x] `styles-provider-config.css`：新增区块样式。

### P22-3 验证 ✅

- [x] UI 单测：67 文件 / 488 测试通过。
- [x] 类型检查：`tsc --noEmit` 通过。
- [x] 核心边界：`verify-core-boundary.sh` 通过（0 违规）。
- [x] 跨进程 smoke：`e2e-smoke.sh` PASS（fps=60）。
- [x] Provider E2E：PASS。
- [x] UX E2E：PASS。
- [x] 视觉基线：80 张通过。
- [x] Lint：0 error。
- [x] 随 `0.17.0` 完成桌面打包、七项回归与独立验收（见发布说明）。

### P22-4 文档 ✅

- [x] 调研、计划、Gate、进度、路线图、经验日志。

## 2. 验收标准

1. MiniMax M Plan 的 Provider 编辑器里出现「套餐新模型 → DeepSeek-Flash」，含上下文 1M、输出 384K、思考档位。
2. 点击「添加」后模型出现在模型列表，并能在模型下拉里选中。
3. 该模型的思考档位包含 `medium` / `xhigh`，请求映射为 `thinking.type=enabled` + `output_config.effort`（`disabled` 走 `thinking.type=disabled`）。
4. 内置模板日后收录该模型时，目录条目自动消失，不产生重复成员。
5. 核心源码零修改。

## 3. 已知限制

- `DeepSeek-Flash` 的 id 来自官方 API 枚举，未经真实 Key 推理验证；用内置「连接测试」判定。
- 目录当前只覆盖 MiniMax 两个模板。
- 本轮不新增桌面打包改动，也不动 `references/`。
