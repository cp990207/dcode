# Phase 18 Gate：对话内容宽度与留白

> 日期：2026-12-10
> 计划：[phase-18-conversation-width.md](../plans/phase-18-conversation-width.md)
> 调研：[conversation-width-ux-2026-12-10.md](../docs/research/conversation-width-ux-2026-12-10.md)
> 状态：✅ 独立验收 `passed=true`

## 目标

消除 AI 对话输出在宽窗口中的多层窄列留白，让正文、代码、表格、工具过程与思考过程占满同一响应式内容列，同时保留用户气泡、窄屏边距、顶部对齐和单一滚动所有者。

## 根因证据

- Phase 6 后置 `:root` 规则把 `--content-max` 覆盖为 `880px`，根 token 的 `960px` 并未最终生效。
- 助手正文与 Markdown 再限制为 `72ch`；工具组/工具卡为 `820px`；思考过程为 `76ch`。
- 旧实现新增 UX 断言实测：1280px 内容列 `880px`，助手正文仅 `543.375px`，断言按预期失败。
- 视觉基线中代码块约 `542px`、工具组约 `820px`，与内容列右边缘不一致。

## 实现摘要

- `--content-max` 统一为 `1440px`，删除 Phase 6 的 `880px` 后置覆盖。
- 助手正文、Markdown、工具组、工具卡与思考过程使用 `100%` 同列宽；子 Agent 卡移除 `820px` 上限并保留 22px 语义缩进。
- composer 与 statusbar 从硬编码 `880px` 改为引用 `--content-max`。
- 保留用户气泡 `72%` 右对齐、`24px` 最小边距、内部滚动与 `overscroll-behavior:contain`。
- 不修改 React 状态、ZCode 核心、协议、桌面壳或 references；Phase 18 当时产品版本保持 `0.13.0`，后续 `v0.14.0` 发布包含本修复。

## 验收结果

| 检查 | 结果 |
| --- | --- |
| `pnpm --filter @dcode/ui test` | ✅ 55 文件 / 391 测试通过 |
| `bash scripts/build-dcode-ui.sh` | ✅ 构建与 `version.json` 生成 |
| `bash scripts/e2e-smoke.sh` | ✅ 500 轮通过；独立复跑 `load=235ms nodes=21590 fps=60` |
| `bash scripts/e2e-ux.sh` | ✅ 1280px 内容列 `956px`、1600px `1276px`；正文/Markdown/思考/输入区占满并对齐；768px 无横向溢出 |
| `bash scripts/e2e-visual.sh --update` | ✅ 64 张基线按有意 UI 变化更新；人工检查 chat/tool/reasoning 明暗与窄屏图 |
| `bash scripts/e2e-visual.sh` | ✅ 64 张通过（±2 AA 容差，≤0.1% 像素） |
| `pnpm typecheck` | ✅ 通过 |
| `pnpm lint` | ✅ 0 error / 549 个既有 warning |
| `pnpm architecture:check --changed` | ✅ 0 violation |
| `bash scripts/verify-core-boundary.sh` | ✅ 工作副本核心源码与参考快照一致 |
| `git diff --check` | ✅ 通过 |
| 独立验收 | ✅ 全新验证者复跑单测、UX、smoke、视觉、类型检查、Lint、核心边界、diff 与文档互链；`passed=true`，evidence 非空 |

## 风险与边界

- 超宽屏仍保留 `1440px` 上限，避免无限拉长文本行；当前用户反馈优先充分利用可用宽度。
- 短会话底部空白是顶部对齐聊天区的正常未占用高度；本轮不改为底对齐，避免破坏长历史阅读和滚动跟随。
- 宽度变化会改变换行和内容高度；smoke 500 轮性能回归通过，长消息/代码折叠阈值不变。
- 视觉基线是机器本地的；跨字体或浏览器环境仍需按既有策略重新生成。
- 当前工作树包含本轮之前已有的未提交修复；本 Gate 只记录 Phase 18 相关改动，不替代其他改动的验收。

## 收口条件

独立验证者已亲自运行相关命令、主动反证，并返回 `passed=true` 且 `evidence` 非空的 JSON。首轮仅发现三份文档缺少双向链接；修正后复跑互链与 `git diff --check` 均通过，代码与测试证据在修正期间未发生变化。Phase 18 独立验收通过。
