# Phase 7 Gate G7：输入区与浮层细节（2026-12-03）

> 结论：**工程完成；最终回归 10/10 PASS；已合并回 `phase/4-stability`，tag `p7-done`；随后随 Phase 4–7 整合进 `main`（`phase-4-rc`）**。
> 分支：`phase/7-polish`（基于 `phase/4-stability`，tag `p7-start`）。
> 计划：[plans/phase-7-composer.md](../plans/phase-7-composer.md)；审计：[docs/research/uiux-composer-2026-12.md](research/uiux-composer-2026-12.md)。
> 证据：`artifacts/p7/`（gitignored）。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P7-0 | 两张参考图/DSH 源码审计 + 计划 | ✅ | UX-034…041；`uiux-composer-2026-12.md`；tag `p7-start` |
| P7-1 | 输入区去聚焦高亮 | ✅ | 聚焦前后 `border-color`/`box-shadow` 完全一致；UX E2E 断言 |
| P7-2 | 上下文环形触发器 + 锚定浮层 | ✅ | 264px/16px；三行图例；分段条；`contextGroups` 6 单测；UX E2E 锚定/关闭 |
| P7-3 | 模型两级菜单 + 推理等级 | ✅ | 模型/推理等级下钻；勾选；切换成功；`formatModelLabel` 4 单测；CAS 修复 |
| P7-4 | 关于页版本 | ✅ | `@dcode/ui` 0.7.0；`version.json.phase`；关于页 `v0.7.0` + Phase 7 |
| P7-5.1 | 单测/E2E | ✅ | **236 单测**；smoke PASS；UX E2E PASS（输入焦点/上下文/模型/关于） |
| P7-5.2 | 视觉/全量回归 | ✅ | **10/10 PASS**；视觉 32 张（±2 AA 容差）；doctor 20 OK / 0 WARN / 0 FAIL |
| P7-5.3 | 文档/合并/tag | ✅ | 本文件；合并 `phase/4-stability`；tag `p7-done` |

关键提交：

- `eb2edfa` P7-0 审计与计划
- `c17e633` P7-1 输入区去聚焦高亮
- `e43cbc7` P7-2 上下文浮层
- `0eac1a2` P7-3 模型两级菜单
- `52d6f6c` P7-4 版本 0.7.0 与产品阶段
- `e4aef81` P7-5 视觉基线稳定化

## 2. 回归结果（2026-12-03，HEAD `e4aef81`）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功 |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 35 文件 / **236 通过** |
| 功能冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS（输入焦点恒定/上下文浮层/模型与档位切换/关于 0.7.0） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 视觉 | `bash scripts/e2e-visual.sh` | 32 张通过（±2 AA 容差，≤0.1% 像素） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据工具 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | 通过（仅 workspace/lock 允许差异） |
| 环境体检 | `bash scripts/doctor.sh --deep` | PASS（20 OK / 0 WARN / 0 FAIL） |

汇总：**10/10 PASS**；证据 `artifacts/p7/final-regression-2026-12-03.txt`。

## 3. 用户反馈闭环

| 用户反馈 | 问题 ID | 状态 |
| --- | --- | --- |
| 输入框一点击边框就变，不协调；不要触发高亮 | DF-017 / UX-034 | ✅ 聚焦前后表面完全一致 |
| 上下文点击后上方出现一块“框”，参考 DSH 截图 | DF-018 / UX-035/036 | ✅ 264px 锚定浮层；环形触发器；三行图例/分段条 |
| 模型选择简陋，参考 DSH 设计 | DF-019 / UX-037–039 | ✅ 模型/推理等级两级菜单；触发器显示“模型 + 档位” |
| 关于页还是 P4 版本 | DF-020 / UX-040 | ✅ v0.7.0 + `Phase 7 · 输入与菜单细节` |

## 4. 自评分（10 分制）

| 维度 | 分数 | 说明 |
| --- | --- | --- |
| 参考图还原 | 9.5 | 上下文浮层的头部/分段条/三行图例、模型菜单的两级行与触发器均对齐；未实现 DSH 的 Agent Team 开关（能力缺口） |
| 交互完整性 | 9.0 | Esc/外点/键盘/焦点返回/切换中/失败内联提示；模型列表暂无搜索 |
| 代码质量 | 8.5 | 新组件与纯函数分层清晰；`styles.css` 仍有旧 context/model 死规则未清理 |
| 测试与证据 | 9.5 | 236 单测；UX E2E 覆盖几何/结构/切换；视觉 32 张；全量 10/10 |
| 文档与可追溯 | 9.5 | 审计/计划/Gate/优化记录/经验库同步；每个增量独立提交 |
| **总体** | **9.2** | 目标问题全部闭环；剩余扣分主要是能力缺口与 CSS 清理 |

**做得好的地方**

1. 不是“换皮肤”，而是把输入区、上下文、模型三个高频触点按 DSH 的信息层级重做，并保留既有中性色体系。
2. 模型切换链路发现并修复了旧实现缺少 `baseRevision` 的真实 bug（此前切换会 `proto.invalidPayload`）。
3. 视觉基线从“字节哈希”升级为“解码像素 + ±2 AA 容差”，解决了圆角/阴影的 1–2 LSB 抖动。
4. 每个任务都有独立提交、测试/截图证据和回滚点。

**不足与下一步**

1. 模型列表无搜索；模型多时需要滚动（DSH 在 >4 个模型时显示搜索）。
2. 上下文分组的 token 数是按字符占比分配的近似值（`~`），不是 provider 精确分组。
3. `styles.css` 中旧 `.context-panel`/`.model-select` 规则未删除，留待 CSS 整合。
4. DSH 的“启用智能体团队协作”开关在 ZCode 协议中没有对应能力，未伪造。
5. 视觉容差是机器/字体相关的；跨机器仍需 `--update`。

## 5. 已知限制

1. **无 Agent Team 开关**：ZCode 会话协议未暴露团队协作开关；第三行不实现。
2. **token 估算**：总量用 provider 的 `usedTokens`，组内按字符占比分配；显示 `~`。
3. **模型展示名**：协议无 displayName；`formatModelLabel` 把 id 转成可读标签，未知 id 原样保留。
4. **模型搜索**：未实现；大目录需要滚动。
5. **CSS 债务**：旧上下文/模型选择规则仍在 `styles.css`，未做整体合并。
6. **视觉基线**：32 张，SHA-256 为像素哈希；比较使用 ±2/0.1% 容差；跨机器需重建。
7. **G4 时间门控**：Phase 7 不改变 G4 结论；dogfooding 仍至 2026-12-17。

## 6. 收口步骤

```bash
# 1) 干净构建 + 最终 10 项回归
bash scripts/build-dcode-ui.sh
pnpm --filter @dcode/ui test
bash scripts/e2e-smoke.sh
bash scripts/e2e-ux.sh
bash scripts/e2e-resilience.sh
bash scripts/e2e-visual.sh
bash scripts/test-startup.sh
bash scripts/test-data-tools.sh
bash scripts/verify-core-boundary.sh
bash scripts/doctor.sh --deep

# 2) 记录证据 artifacts/p7/final-regression-2026-12-03.txt
# 3) 更新本文件/status/roadmap/AGENTS/README/优化记录/经验库
# 4) fast-forward 合并 phase/7-polish -> phase/4-stability
# 5) tag p7-done
```

## 7. 变更记录

- 2026-12-03：Phase 7 工程完成；236 单测；UX E2E 覆盖输入焦点/上下文/模型/关于；视觉 32 张；最终回归 **10/10 PASS**；tag `p7-done`，随后随 Phase 4–7 整合进 `main`（`phase-4-rc`）。
