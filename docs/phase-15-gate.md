# Phase 15 Gate：思考过程流式展示与排版

> 日期：2026-12-07
> 分支：`fix/reasoning-stream-ux`
> 计划：[phase-15-reasoning-stream.md](../plans/phase-15-reasoning-stream.md)
> 调研：[reasoning-stream-ux-2026-12-07.md](../docs/research/reasoning-stream-ux-2026-12-07.md)
> 状态：✅ 独立验收 `passed=true`，已合并 `main`，tag `phase-15-done`

## 目标

修复思考过程“整段突然出现”的观感：运行态自动展开并平滑显示真实到达的增量，用衬线排版区分正文；完成后自动收起，用户手动控制优先。

## 实现摘要

- 新增 `ReasoningMessage`、`useReasoningReveal`、`reasoningDisplay` 与 `styles-reasoning.css`。
- 运行态 `streaming` 自动展开；`complete/interrupted` 在 reveal 完成后自动收起；用户手动操作后不再覆盖。
- rAF reveal 只平滑已到达文本；小增量逐帧出现，大积压加速；不拆分 UTF-16 代理对；reduced motion 直接显示完整文本。
- reasoning 正文使用衬线字体 token、次级字号与柔和墨色；限高内部滚动，默认贴底，用户上滚后暂停。
- 已结算的空/纯空白 reasoning 不占行；streaming 空行显示 pending 占位；`interrupted` 显示“已中断”，不伪造失败原因。
- UX E2E 增加带延迟的 Anthropic thinking mock；视觉基线新增 `reasoning` 目标。

## 验收结果

| 检查 | 结果 |
| --- | --- |
| `pnpm --filter @dcode/ui test` | ✅ 52 文件 / 378 测试通过 |
| `bash scripts/build-dcode-ui.sh` | ✅ 通过；`version.json` 生成 |
| `bash scripts/e2e-smoke.sh` | ✅ 通过；500 轮 `load=214ms nodes=21590 fps=60` |
| `bash scripts/e2e-ux.sh` | ✅ 通过；真实分段 reasoning 增长、`data-revealing=true` 且可见文本落后 canonical、字体区分、自动收起、流式手动收起与完成前手动展开断言通过 |
| `bash scripts/e2e-visual.sh --update` | ✅ 64 张基线更新 |
| `bash scripts/e2e-visual.sh` | ✅ 64 张通过（±2 AA 容差，≤0.1% 像素） |
| `bash scripts/verify-core-boundary.sh` | ✅ 通过；工作副本核心与参考快照一致 |
| `git diff --check` | ✅ 通过 |

## 风险与边界

- 普通 `/ws` 的 150ms flush/coalesce 仍可能合并短 reasoning；UI 只能平滑真实到达帧，不能恢复已被协议丢弃的中间 delta。本轮不改 V4 传输或核心。
- reasoning 使用纯文本保留换行，不渲染 Markdown，避免长文本逐 chunk 解析成本。
- 产品版本保持 `0.13.0`；桌面壳与核心未改。
- 既有 Vite >500kB chunk 警告与 Node 24.23.0 / CLI 声明 24.14.0 差异为非阻断环境项。

## 代码审查

- 只读审查无 P0；两项 P1 验收缺口已补齐：E2E 现在直接证明 reveal 队列落后于 canonical 文本，并覆盖流式手动收起与完成前手动展开。
- P2 已处理：文本回退用 `visibleText !== text` 判定；滚动区补 `role/aria-label/tabIndex`；摘要进入可访问名称前截断；摘要仅在收起态计算并避免无意义的 CRLF 全量替换。
- 残留非阻断项：reduced motion 与超长 reasoning 滚动跟随尚无独立动态基准；当前由实现、静态测试与视觉检查覆盖。

## 独立验收

全新独立验证者复跑单测、构建、smoke、UX、视觉与核心边界，并额外反证依赖、Phase 14 结论可见性与核心 tracked 路径。8 组主命令与反证检查全部退出 0，返回 `passed=true`，证据非空。

收口：`--no-ff` 合并 `main`，annotated tag `phase-15-done`，修复分支删除；产品版本保持 `0.13.0`。
