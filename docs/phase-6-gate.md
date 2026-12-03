# Phase 6 Gate G6：UI/UX 细节打磨（2026-12-03）

> 结论：**工程项完成；最终回归 10/10 PASS；已 fast-forward 合并回 `phase/4-stability`，tag `p6-done`；随后随 Phase 4–7 整合进 `main`（`phase-4-rc`）**。
> 分支：`phase/6-polish`（基于 `phase/4-stability`）。
> 计划：[plans/phase-6-polish.md](../plans/phase-6-polish.md)；审计：[docs/research/uiux-polish-2026-12.md](research/uiux-polish-2026-12.md)；ADR：[ADR-004](adr/ADR-004-workspace-directory-picker.md)。
> 证据：`artifacts/p6/`（gitignored）。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P6-0 | 第二轮反馈审计 + 计划 | ✅ | UX-017…033；`artifacts/p6/audit/`；`p6-0-dir-probe.txt`；tag `p6-start` |
| P6-1.1 | 路径工具 | ✅ | `paths.test.ts` 12 通过 |
| P6-1.2 | 目录 RPC 适配 | ✅ | `projectService.readDirectory`；`directories.test.ts` 6 通过；E2E 日志 `project.readDirectory` |
| P6-1.3 | 目录选择器 | ✅ | `DirectoryPicker.tsx`；`styles-picker.css`；面包屑/路径编辑/快捷位置/隐藏/键盘/错误态 |
| P6-1.4 | 添加工作区集成 | ✅ | UX E2E 浏览→选择→回填→添加/切换 PASS |
| P6-2.1 | 中性 token/圆角 | ✅ | `--bubble-*`、`--focus-ring`、`--control-*`；6/8/10/12/16/20 |
| P6-2.2 | 用户气泡 | ✅ | light `rgb(236,235,230)` / dark `rgb(42,43,48)`，16px，inset 内描边 |
| P6-2.3 | 输入/模型/发送 | ✅ | composer 2px 中性环；model 30/10；send ink/bone |
| P6-2.4 | 设置/主按钮 | ✅ | 主按钮 light ink / dark bone；搜索/Provider 中性 |
| P6-3.1 | 加号居中 | ✅ | 24×24，DOM cx 245=245；E2E 误差 ≤0.5px |
| P6-3.2 | icon-only 统一 | ✅ | 24px 点击区、padding 0、focus offset 0；toast/close 24px |
| P6-3.3 | 控件几何 | ✅ | 30px 模型/发送；composer actions 对齐；无布局跳动 |
| P6-4.1–4.5 | 细节巡检 | ✅ | 侧栏/设置/顶栏/浮层/移动端；内容列 880px；移除死附件按钮 |
| P6-5.1 | 单测/E2E | ✅ | 223 单测；UX E2E PASS；smoke PASS |
| P6-5.2 | 视觉/全量回归 | ✅ | **10/10 PASS**；223 单测；视觉 24 张连续两次零差异；`artifacts/p6/final-regression-2026-12-03.txt` |
| P6-5.3 | 文档/合并/tag | ✅ | 本文件；合并 `phase/4-stability`；tag `p6-done` |

## 2. 回归结果（2026-12-03）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 33 文件 / **223 通过** |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功 |
| 功能冒烟 | `bash scripts/e2e-smoke.sh` | PASS |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS（目录选择/中性气泡/焦点几何/归档/设置/窄屏） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS（崩溃兜底/重连/历史恢复） |
| 视觉 | `bash scripts/e2e-visual.sh` | 24 张更新后连续两次零差异 |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据工具 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | 通过（仅 workspace/lock 允许差异） |
| 环境体检 | `bash scripts/doctor.sh --deep` | PASS（20 OK / 0 WARN / 0 FAIL，干净工作区） |

汇总：**10/10 PASS**；证据 `artifacts/p6/final-regression-2026-12-03.txt`（HEAD `3d4cda3`）。

## 3. 用户反馈闭环

| 用户反馈 | 问题 ID | 状态 |
| --- | --- | --- |
| 新增工作区要手写路径，应有文件夹选择框 | UX-017 / DF-013 | ✅ 浏览…目录选择器 + 手动兜底 |
| 暗/亮主题下“我的输入框”是绿色，想要黑白灰高级感 | UX-018 / DF-014 | ✅ 用户气泡中性暖灰；主按钮 ink/bone |
| 模型选择/输入聚焦廉价，不要变色，来点圆角 | UX-019/020 / DF-015 | ✅ 中性 2px 环；model 30/10；composer 16 |
| hover 工作区“+”黑框不在中心/偏移 | UX-021/028 / DF-016 | ✅ 24×24 padding 0；图标中心误差 0；移除原生 title |
| “这样的细节还有很多” | UX-022…033 | ✅ 圆角/边框/焦点/顶栏/菜单/toast/移动端巡检 |

## 4. 已知限制

1. **目录选择器**：无盘符枚举/新建文件夹/递归搜索；500 是客户端显示上限，RPC 仍返回完整列表；大目录/网络盘可能慢；Windows 隐藏属性不可见。
2. **路径语义**：符号链接按逻辑路径保存；`saveProject` 跟随链接，目标移动后工作区可能失效。
3. **CSS 覆盖链**：`styles.css` 仍有历史重复规则（UX-027）；本阶段只改最终生效块，未做大重构。
4. **品牌色**：青绿仍用于链接、选中文件夹、状态点等小面积；大面积表面已中性化。
5. **视觉基线**：SHA-256 与机器/字体相关；跨机器需 `--update`。
6. **G4 时间门控**：Phase 6 不改变 G4 结论；dogfooding 仍至 2026-12-17。

## 5. 收口步骤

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

# 2) 记录证据 artifacts/p6/final-regression-2026-12-03.txt
# 3) 更新本文件/status/roadmap/AGENTS
# 4) fast-forward 合并 phase/6-polish -> phase/4-stability
# 5) tag p6-done
```

## 6. 变更记录

- 2026-12-03：Phase 6 工程完成；223 单测；UX E2E 覆盖目录选择/几何；视觉 24 张连续零差异；最终回归 **10/10 PASS**（doctor 20 OK / 0 WARN）；已 tag `p6-done`，随后随 Phase 4–7 整合进 `main`（`phase-4-rc`）。
