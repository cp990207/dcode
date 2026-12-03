# Phase 7：输入区与浮层细节（2026-12-03）

> 目标：落实第三轮用户反馈——输入框点击不高亮、上下文改为 DSH 式锚定浮层、模型选择改为两级菜单、关于页版本更新。
> 分支：`phase/7-polish`（基于 `phase/4-stability`，tag `p7-start`）。
> 审计：[docs/research/uiux-composer-2026-12.md](../docs/research/uiux-composer-2026-12.md)。
> 证据：`artifacts/p7/`（gitignored）。

## 0. 范围与非目标

**范围内**

- 输入区聚焦视觉归零。
- 上下文：状态栏环形触发器 + 锚定浮层（头部、分段条、三行图例）。
- 模型：触发器（模型 + 档位 + chevron）+ 两级浮层（模型 / 推理等级）。
- 关于：版本 `0.7.0` + 产品阶段。
- 单测、UX E2E、视觉基线、全量回归、Gate 文档。

**非目标**

- 不修改 ZCode 核心；不新增 Server API。
- 不伪造 DSH 的“智能体团队协作”开关（协议无此能力）。
- 不重构整个 `styles.css`；新样式放独立 `styles-menus.css`。
- 不改变 Phase 5/6 的配色基调与布局骨架。

## 1. 任务拆分

### P7-0 审计与计划

- 分析两张参考图与 DSH 源码（`ContextMeter`、`ModelSelect`）。
- 落库审计 `docs/research/uiux-composer-2026-12.md` 与本计划。
- 建立分支 `phase/7-polish`、tag `p7-start`。
- **验收**：审计覆盖 UX-034…041；计划含验收/验证/回滚。

### P7-1 输入区去聚焦高亮

- 覆盖 `.composer:focus-within`：边框/阴影与默认态一致，不再出现 2px 环。
- 保留 `textarea` 自身 `outline: none` 与光标。
- **验收**：聚焦前后 computed `border-color`、`box-shadow` 完全一致。
- **验证**：UX E2E 断言；视觉基线（chat 目标）零差异。
- **回滚**：恢复 `.composer:focus-within` 的 P6 规则。

### P7-2 上下文浮层

- 新增 `zcode/contextGroups.ts`：7 源 → 3 组，按字符占比分配 `usedTokens`，输出分组 token / 宽度；无 breakdown 时单段。
- 新增 `ContextPopover.tsx`：锚定浮层、头部百分比与 `~used / max`、4px 分段条、三行图例、阈值告警；Esc/外点关闭。
- 状态栏触发器改为 14px 环形进度 + 百分比（DSH 形态）；移除内嵌 `ContextPanel` 渲染与右侧重复数字。
- `?panels=1` 夹具改为浮层预览；保留 `ContextInfo` 类型。
- **验收**：三行标签为 系统提示词 / 工具定义 / 对话消息；分段宽度和 ≈ 总百分比；浮层位于触发器上方 8px。
- **验证**：`contextGroups` 单测；UX E2E；新增视觉目标。
- **回滚**：恢复 `ContextPanel` 内嵌渲染与状态栏文字按钮。

### P7-3 模型两级菜单

- 新增 `lib/modelLabel.ts`：模型 id → 可读标签（`deepseek-v4-pro` → `DeepSeek V4 Pro`），未知 id 原样；档位标签 `max` → `Max`。
- 新增 `ModelMenu.tsx`：触发器（模型 + 档位 + chevron）、根面板（模型 / 推理等级）、列表面板（分组、勾选、返回）、键盘与外部关闭、失败内联提示。
- 连接层 `switchModel(providerId, modelId, thought?)`：模型切换传空档位（核心选默认），档位切换传当前模型 + 目标档位。
- `App` 用 `ModelMenu` 替换原生 `<select>`。
- **验收**：根面板两行；模型列表勾选当前模型；档位列表来自 `config.thoughtLevels`；触发器同步；切换失败不静默。
- **验证**：`modelLabel` 单测；UX E2E（打开、下钻、返回、关闭）；视觉目标。
- **回滚**：恢复原生 `<select>` 与 `switchModel` 旧签名。

### P7-4 关于页版本

- `workbench/apps/dcode-ui/package.json`：`0.7.0`，新增 `dcode.phase`。
- 构建脚本写入 `version.json.phase`；`version.ts` 解析并新增“产品阶段”行。
- 关于页展示 `v0.7.0` 与 `Phase 7 · 输入与菜单细节`。
- **验收**：关于页出现 `v0.7.0`、阶段行；单测覆盖解析。
- **回滚**：恢复版本号与 `version.json` 字段。

### P7-5 回归与收口

- 新增视觉目标：`context-popover`、`model-menu`（明暗 × 1280/768）。
- 全量 10 项回归：构建、单测、smoke、UX E2E、韧性、视觉、启动、数据、核心边界、doctor。
- 更新 `docs/uiux-optimization-log.md`、`progress/status.md`、`progress/dogfooding.md`、`AGENTS.md`、`README.md`、`plans/roadmap.md`、`experience/log.md`。
- Gate 文档 `docs/phase-7-gate.md`：交付矩阵、回归结果、自评分、限制。
- 合并回 `phase/4-stability`，tag `p7-done`。
- **验收**：10/10 PASS；视觉零差异；工作区干净。

## 2. 依赖与顺序

```
P7-0 → P7-1 ─┬→ P7-2 ─┬→ P7-5
              └→ P7-3 ─┤
                 P7-4 ─┘
```

P7-2 与 P7-3 可并行（不同文件、不同浮层）；P7-4 独立。P7-5 依赖全部完成。

## 3. 验收清单（Gate 前）

- [ ] 输入框聚焦前后边框/阴影一致。
- [ ] 上下文浮层三行图例、分段条、锚定位置正确。
- [ ] 模型菜单两级可下钻/返回/勾选，触发器同步。
- [ ] 关于页显示 `v0.7.0` 与 Phase 7。
- [ ] 单测、UX E2E、smoke、韧性、视觉、启动、数据、边界、doctor 全绿。
- [ ] 文档同步、Gate 落库、合并与 tag 完成。

## 4. 进度

| 任务 | 状态 | 证据 |
| --- | --- | --- |
| P7-0 | ✅ 完成 | 审计/计划落库；分支与 tag |
| P7-1 | ✅ 完成 | `.composer:focus-within` 不再改边框/阴影；UX E2E 聚焦前后 computed style 一致 |
| P7-2 | ✅ 完成 | 环形触发器 + 264px 锚定浮层；三组图例/分段条；`contextGroups` 6 单测；UX E2E 结构/锚定/关闭；smoke PASS |
| P7-3 | ✅ 完成 | `ModelMenu` 两级浮层 + 触发器；`formatModelLabel` 单测；CAS 修复；UX E2E 模型/档位切换通过；smoke PASS |
| P7-4 | ✅ 完成 | `@dcode/ui` 0.7.0；`version.json.phase`；关于页显示 `v0.7.0` + `Phase 7 · 输入与菜单细节`；单测/UX E2E |
| P7-5 | ✅ 完成 | 236 单测；UX E2E；视觉 32 张（±2 AA）；**10/10 PASS**；Gate/合并/tag `p7-done` |

## 5. 自评价

**做得好**

- 三个高频触点（输入、上下文、模型）都按参考图重做，并保留既有中性色体系；没有换皮。
- 发现并修复 `switchModelConfig` 缺少 `baseRevision` 的旧 bug；模型/档位切换首次真正可用。
- 视觉门禁从字节哈希升级为像素比较 + ±2 AA 容差，消除了圆角/阴影抖动。
- 每个任务独立提交、独立验证，最终 10/10 回归。

**不足**

- 模型列表没有搜索；上下文 token 分组是近似值；旧 CSS 规则未清理。
- DSH 的 Agent Team 开关无协议能力，未实现（不伪造）。

**结论**：目标问题全部闭环；自评分 9.2/10。详见 [Gate G7](../docs/phase-7-gate.md)。
