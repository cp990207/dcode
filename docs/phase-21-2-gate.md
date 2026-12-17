# Phase 21.2 Gate：实时 Token 详情布局优化

- 日期：2026-12-17
- 分支：`phase/21-statusbar-token-rate`
- 计划：[plans/phase-21-statusbar-token-rate.md](../plans/phase-21-statusbar-token-rate.md)
- 经验：EXP-0099 / EXP-0100 / EXP-0101

## 验收标准

1. “请求模型”和“统计口径”使用通栏布局，标签保持单行，值使用完整内容宽度。
2. 桌面与 390px 下两条长文本行值不超过 2 行，所有值无横向溢出，浮层不超出视口。
3. UI 单测、生产构建、类型检查、Lint、smoke、UX 与视觉回归通过。
4. 桌面七项回归与打包成品交互/浮层验证通过；根目录 `release/0.16.0` 未覆盖。

## 结果

- UI：67 文件 / 489 单测通过；生产构建与类型检查通过；Lint 0 error。
- smoke：500 轮，60fps。
- UX：真实流式与空闲指标场景通过；桌面/390px 均断言长文本行通栏、值不超过 2 行、无横向溢出。
- 视觉：80 张通过。
- 桌面七项回归：7/7；win-unpacked `total=1523ms`，portable `extraction=11136ms total=3713ms`，均 connected 与 workspace 持久化通过。
- 打包成品：`ExitPlanMode` 批准闭环通过；桌面/390px 浮层中“请求模型”1 行、“统计口径”2 行，值宽 254px，标签与数值均无溢出。
- 产物：`artifacts/phase21-preview-4/`；便携包 SHA-256 `c886ebdaf8799ffd864c9a84ca2ddc6aa3396262eac65cc199a3c4fc5e6760f5`。
- 根目录 `release/manifest.json` SHA-256 仍为 `9647c116ab6aa5450842affdcdbacb27fa9d5c86fb35c80026666f631b52e10d`。

## 独立验收

- 全新验证者顺序复跑单测、类型检查、UX、脚本语法、产物哈希、打包成品交互/浮层、版本隔离、视觉数量与桌面回归标记，`passed=true`，evidence 非空。
- 证据：`artifacts/phase21-preview-4/independent-verification.json`。
- 已知风险：首次并行 UX 运行在既有 Esc 草稿断言出现一次时序失败，顺序重跑通过；与本次布局断言无关，已记录在验收 JSON。

## 正式发布

- 本修复随 `0.17.0` 正式发布；annotated tag `v0.17.0` / `phase-22-done` 指向合并提交 `c97b561`。
- 发布范围、产物哈希与最终验收见 [0.17.0 发布说明](release-0.17.0.md)。
