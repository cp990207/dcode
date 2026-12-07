# Phase 15：思考过程流式展示与排版（2026-12-07）

> 分支：`fix/reasoning-stream-ux`（基于 `main` @ `1824539`）
> 调研：[docs/research/reasoning-stream-ux-2026-12-07.md](../docs/research/reasoning-stream-ux-2026-12-07.md)
> 状态：已收口（独立验收 `passed=true`，已合并 `main`，tag `phase-15-done`）

## 目标

让 reasoning 在网络增量到达后逐步显示，而不是首次展开时整段跳出；用次级衬线排版与正文区分；运行态自动展开、结算后自动收起，并保留用户手动控制。

## 范围

- 只改 `workbench/apps/dcode-ui` 与测试/文档。
- 复用现有 V4 `reasoning` row 的 `text` delta 和 `state`，不修改 ZCode Agent 核心、协议或事件顺序。
- 不引入 Markdown 渲染、动效库或新依赖；reasoning 正文使用纯文本保留换行。
- 产品版本保持 `0.13.0`，本轮不创建新发布版本。

## 任务

### P15-0 基线与调研 ✅

- 记录 `main` 基线并建立短修复分支。
- 审计 dcode 当前 `<details><pre>` 渲染、V4 delta 路径与测试缺口。
- 调研 DSH 的 disclosure/次级排版/帧级发布，以及 ZCode 的折叠摘要、纯文本限高滚动、reduced motion 与终态语义。

### P15-1 展示规格与纯函数 ✅

- 新增 reasoning 摘要、reveal 步长与状态映射纯函数。
- 明确 `streaming / complete / interrupted` 展示；空 reasoning 不占行。
- 明确用户交互优先于自动展开/收起。

### P15-2 组件与样式 ✅

- 新增 `ReasoningMessage`：运行态自动展开、限高内部滚动、贴底跟随、用户上滚暂停、流式光标、完成后自动收起。
- 新增轻量 rAF reveal 队列：小增量逐帧出现，大积压加速追上；reduced motion 直接显示完整文本。
- 新增衬线 reasoning 字体 token 与独立样式文件，移除旧 `.reasoning pre` 等宽样式。

### P15-3 测试与视觉 ✅

- 单测覆盖 reasoning delta、摘要、reveal 步长、代理对不拆分、空态与静态可访问属性。
- UX E2E 使用分段 reasoning mock，断言运行态展开、文本长度增长、字体不同、光标、自动收起与手动展开。
- 新增 reasoning 视觉 fixture 与明暗/桌面/窄屏基线。

### P15-4 回归与文档 ✅

- `pnpm --filter @dcode/ui test`
- `bash scripts/build-dcode-ui.sh`
- `bash scripts/e2e-smoke.sh`
- `bash scripts/e2e-ux.sh`
- `bash scripts/e2e-visual.sh --update` 后再次普通运行
- `bash scripts/verify-core-boundary.sh`
- `git diff --check`
- 更新 `progress/status.md`、`plans/roadmap.md`、`experience/log.md`、`AGENTS.md` 与 Gate。

### P15-5 独立验收与收口 ✅

- 全新独立验证者只读复跑关键命令并返回 JSON。
- `passed=true` 后 `--no-ff` 合并 `main`，打 annotated tag `phase-15-done`，删除修复分支。
- 如桌面产物需要同步，重建 0.13.0 桌面包并复跑桌面验收。

## 验收标准

1. 真实分段 reasoning 在完成前可见正文长度逐步增长，运行态 `aria-expanded=true`、`aria-busy=true`。
2. reasoning 正文计算字体与 assistant 正文不同；运行态有光标，结算后消失。
3. 未操作时结算并 reveal 完成后自动收起；手动展开保持；手动收起运行态不被强制打开。
4. `interrupted` 显示“已中断”，不伪造失败原因；已结算的空/纯空白 reasoning 不渲染，streaming 空行显示 pending 占位。
5. 长 reasoning 限高内部滚动，默认贴底，用户上滚后暂停跟随；窄屏无横向溢出。
6. 现有工具调用折叠、最终结论保留、会话切换与 500 轮性能回归不退化。
7. 核心边界通过，ZCode Agent 核心零修改。
