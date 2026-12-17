# Phase 21 Gate：底部状态栏 Token 速率与实时读数

> 日期：2026-12-16
> 分支：`phase/21-statusbar-token-rate`
> 计划：[plans/phase-21-statusbar-token-rate.md](../plans/phase-21-statusbar-token-rate.md)
> 调研：[docs/research/statusbar-live-token-rate-2026-12-16.md](../docs/research/statusbar-live-token-rate-2026-12-16.md)

## 1. 交付范围

- UI-only 3 秒滑动窗口输出 TPS、TTFT、停顿与平均速度。
- ASCII/非 ASCII density 估算，官方 `turnHeader.outputTokens` 增量校准。
- 订阅现有 `model.request.metrics`，空闲优先显示精确请求 TPS、输出与 TTFT。
- “实时 Token”pill、详情浮层、确定性夹具与 390px 优先保留速率降级。
- ZCode 核心、V4 schema、Server API、桌面壳和 `references/` 零修改。

## 2. 命令与结果

| 验收项 | 命令 | 结果 |
| --- | --- | --- |
| UI 单测 | 工作副本 `pnpm --filter @dcode/ui test` | ✅ 65 文件 / 471 测试通过 |
| 类型检查 + 生产构建 | 工作副本 `pnpm --filter @dcode/ui build` | ✅ `tsc --noEmit` 与 Vite build 通过 |
| 跨进程 smoke | `node scripts/e2e-smoke.mjs` | ✅ PASS；500 轮 `fps=60`、`nodes=21590` |
| UX E2E | `node scripts/e2e-ux.mjs` | ✅ PASS；真实流式实时读数、空闲精确指标、浮层与 390px 覆盖 |
| 视觉基线更新 | `node scripts/e2e-visual.mjs --update` | ✅ 80 张更新 |
| 视觉基线复跑 | `node scripts/e2e-visual.mjs` | ✅ 80 张通过；独立复算 exact RGBA 哈希 80/80 |
| Lint | 工作副本 `pnpm exec oxlint`（改动 UI 文件） | ✅ 0 error；5 条既有 warning（max-lines / unused params / spread fallback） |
| E2E 脚本 Lint | `oxlint scripts/e2e-ux.mjs scripts/e2e-smoke.mjs` | ✅ 0 warning / 0 error |
| 核心边界 | 按 `.dcode-manifest.sha256` 复算 19,356 文件 SHA-256 | ✅ `unexpectedMismatches=0` |
| 空白检查 | `git diff --check` | ✅ 通过 |

环境说明：当前 Windows 会话没有 `bash` 可执行文件，因此脚本使用等价 PowerShell/Node 命令直接运行；测试、Server、浏览器与隔离数据目录均沿用原脚本实现。

## 3. 关键证据

- 运行中 DSH：`0.3.0-rc.2`；插件：`dsh-live-token-stats@0.4.11`。
- UX 日志确认 `zcode-agent.onDynamicModelRequestMetrics subscribed`，真实 mock 流结束后状态栏进入 `data-live-exact="true"`，详情包含“上次请求输出”。
- 视觉截图确认宽屏显示 `~53 tok/s · ~2,123 token`，空闲显示 `68.7 tok/s · 1,248 token`；窄屏隐藏次级输出但保留速率。
- 核心边界复算：`checked=19356 unexpectedMismatches=0`。

## 4. 已知限制

- 生成中 Token 数与 TPS 是浏览器接收速率估算，不是 Provider 精确逐 chunk 统计。
- Web replayable 约 150ms flush，且不流式下发 `inputText`；工具参数只能在最终行出现时计入。
- `model.request.metrics` 是 live-only；刷新/断线期间的精确请求指标可能缺失，此时回退到行增量结算或产品轮次读数。
- 未引入 DeepSeek V4 BPE 词表，避免把单一模型分词器误用于所有 Provider。

## 5. 独立验收

- [x] 全新独立验证者复跑并返回 `passed=true`，evidence 非空。
- 证据：[artifacts/phase21-independent-verification.json](../artifacts/phase21-independent-verification.json)。
- 首轮独立验收返回 `false`：视觉 current 有 1 张图仅 6 个通道差 1（脚本 ±2 容差已通过），且验收 prompt 把核心清单总数误写为 19,556。隔离重跑视觉后 exact RGBA 达到 80/80；按真实清单 19,356 条复算核心边界后，第二轮独立验收 `passed=true`。产品代码与测试断言未为该结果放宽。

## 6. 桌面预览包（2026-12-16）

- 预览版本：`0.16.1-phase21-preview.1`；阶段：`Phase 21 · 状态栏 Token 速率与实时读数`。
- 产物目录：[artifacts/phase21-preview](../artifacts/phase21-preview/README.md)；便携包 SHA-256：`fbd289ccf1e6a00a7823cbdbec7822fc618a291bdca9eea9261bc2c28a4fcd33`。
- 根目录 `release/` 的 `0.16.0` 产物未覆盖，manifest 仍为 `2026-12-14T09:08:12.981Z`。
- 桌面七项回归通过；win-unpacked 与 portable 均为预览版本、`connected=true`，plugins=11、skills=9、commands=1、mcp=6。
- 打包成品内真实慢速流验证通过：状态栏出现 `~14.2 tok/s · ~2 token`；证据 [packaged-ui-verification.json](../artifacts/phase21-preview/packaged-ui-verification.json) 与 [packaged-live-stats.png](../artifacts/phase21-preview/packaged-live-stats.png)。
- 预览包独立验收 `passed=true`：版本/哈希、打包 UI 标识、win-unpacked 与 portable 烟测、成品内实时读数、旧 `0.16.0` 产物哈希均通过；证据 [independent-verification.json](../artifacts/phase21-preview/independent-verification.json)。

## 7. 正式发布

- 本阶段随 `0.17.0` 正式发布；annotated tag `v0.17.0` / `phase-22-done` 指向合并提交 `c97b561`。
- 发布范围、产物哈希与最终验收见 [0.17.0 发布说明](release-0.17.0.md)。
