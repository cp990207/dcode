# Phase 22 Gate：MiniMax 套餐新模型（DeepSeek）适配

> 日期：2026-12-17
> 计划：[plans/phase-22-minimax-plan-models.md](../plans/phase-22-minimax-plan-models.md)
> 调研：[docs/research/minimax-plan-model-catalog-2026-12-17.md](../docs/research/minimax-plan-model-catalog-2026-12-17.md)

## 1. 交付范围

- dcode UI 侧「套餐模型目录」：按 `templateId` 维护厂商声明的模型与真实参数。
- 创建 Provider 时按目录补齐新模型（默认勾选，可关闭）；Provider 编辑器「套餐新模型」区块可逐个/全部添加。
- `createProvider` 透出 `providerId`，让新模型写进刚建好的 Provider。
- 思考档位标签补 `xhigh`；相关样式、单测与文档。
- ZCode 核心、内置 Provider 配置、V4 协议、Server API 与 `references/` 零修改。

## 2. 命令与结果

| 验收项 | 命令 | 结果 |
| --- | --- | --- |
| UI 单测 | 工作副本 `pnpm --filter @dcode/ui test` | ✅ 67 文件 / 488 测试通过 |
| 类型检查 | 工作副本 `apps/dcode-ui` `npx tsc -p tsconfig.json --noEmit` | ✅ 0 error |
| 生产构建 | `bash scripts/build-dcode-ui.sh` | ✅ Vite build 通过 |
| 跨进程 smoke | `bash scripts/e2e-smoke.sh` | ✅ PASS；`load=309ms nodes=21590 fps=60` |
| Provider E2E | `bash scripts/e2e-provider.sh` | ✅ PASS：Phase 12 Provider E2E 全部通过 |
| UX E2E | `bash scripts/e2e-ux.sh` | ✅ PASS：dcode UX E2E 全部通过 |
| 视觉基线 | `bash scripts/e2e-visual.sh` | ✅ 80 张通过（±2 AA 容差，≤0.1% 像素），无需更新 |
| Lint（UI 改动文件） | 工作副本 `pnpm exec oxlint` | ✅ 0 error；3 条既有 warning（`max-lines` / `unicorn` spread fallback，均在改动之外） |
| Lint（改动脚本） | `oxlint scripts/e2e-*.mjs scripts/lib/*.mjs` | ✅ 0 warning / 0 error |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | ✅ 核心源码与参考快照一致，0 违规 |

## 3. 关键证据

- 用户个人配置只有 `minimax-m-plan-cn`，`personalModelIds` 为空；内置配置 revision 52 的该模板成员为 `MiniMax-M4` / `MiniMax-M3.1-Flash` / `MiniMax-M3.1-Flash-Preview`，确无 DeepSeek。
- 核心 `resolveProviderBuiltinModelIds`（`packages/provider/src/config-service.ts:732`）对模板 Provider 回落到模板 `builtinModelIds`，因此“已存在”判定与个人模型合并都对模板成员成立。
- 个人精确模型规则在解析时最后 overlay（`packages/provider/src/config/model-config.ts:366`），目录写入的上下文 1M、输出 384K、思考档位因此覆盖核心默认的 `["disabled","low","high","max"]`。
- `DeepSeek-Flash` 的 id 取自官方 Anthropic Messages API 的 `model` 枚举；M Plan 页面只给显示名「DeepSeek V4.1 Flash」。

## 4. 顺带修复的 E2E 装置问题

两处都发生在 dcode 自有脚本里，与本次功能无关，但不修就跑不了 E2E：

1. **`ZCODE_SERVER_AUTH_TOKEN` 被继承**：在 dcode 桌面端内置 Agent 里跑 E2E 时，宿主进程带着桌面端的鉴权 token，E2E 自带的 server 继承后 `/api/*` 全部 401，就绪探测超时。`scripts/lib/desktop-test-env.mjs` 现在显式剔除该变量。
2. **Edge 单实例转发**：用户开着 Edge 时 `chromium.launch()` 会把新进程转发给已运行实例后立刻退出（`Target page, context or browser has been closed`）。新增 `scripts/lib/launch-browser.mjs`，普通启动失败后改用独立 profile 的 persistent context；四个 E2E 脚本共用该实现。

## 5. 已知限制

- `DeepSeek-Flash` 的 id 未经真实 Key 推理验证；目录条目均可用内置「连接测试」判定，失败会显式报错。
- 目录当前只覆盖 MiniMax 两个模板（`minimax-m-plan-cn`、`minimax`），结构可按 `templateId` 扩展。
- M Plan 的 `H3` / `H3 Image` 是视频与图片生成模型，不纳入对话链路。
- `0.17.0` 已完成桌面七项回归与打包成品交互/实时 Token 浮层验证；见 [0.17.0 发布说明](release-0.17.0.md)。

## 6. 正式发布

- 版本 `0.17.0`；annotated tag `v0.17.0` / `phase-22-done` 指向合并提交 `c97b561`。
- 桌面七项回归 7/7；打包成品 `ExitPlanMode` 批准闭环与桌面/390px 实时 Token 浮层验证通过。
- 独立验收：全新验证者复跑 12 项发布验收命令，`passed=true`，evidence 非空；证据 `artifacts/release-0.17.0/independent-verification.json`。
