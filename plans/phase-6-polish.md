# Phase 6：UI/UX 细节打磨

> 起点：`phase/4-stability`（Phase 5 已合并，tag `p5-done`）。
> 分支：`phase/6-polish`；审计：[docs/research/uiux-polish-2026-12.md](../docs/research/uiux-polish-2026-12.md)。
> 目标：把“好用”推进到“精致耐用”：目录可选、表面中性、焦点几何准确、控件尺度统一。
> 原则：每个增量独立可验证、有证据、有提交、可回滚；先审计后改；保留暖纸/墨色/青绿品牌基调。

## 1. 范围与不变量

**做**

- 添加工作区：目录浏览选择器（面包屑、快捷入口、目录列表、隐藏开关、键盘、错误态），保留手动输入兜底。
- 中性表面：用户消息气泡、输入区聚焦、模型选择、发送/主按钮去大面积青绿；强调色回到小面积。
- 焦点与几何：修复工作区“+”图标偏移；统一 icon-only 点击区、focus ring、控件高度与圆角。
- 细节巡检：侧栏、设置、顶栏、状态栏、浮层的边界/间距/图标/交互。
- 测试与证据：路径工具单测、目录选择器组件测试、UX E2E 扩展、视觉基线更新、全量回归。

**不做**

- 不改 `.work/zcode` 核心、不新增 Server API、不改会话协议。
- 不做 DSH 双列 Miller 浏览器/新建文件夹；本阶段单列 + 面包屑 + 快捷入口。
- 不引入 UI 组件库/图标库；不复制 DSH 源码或样式资产。
- 不改品牌色相；不做移动端手势、侧栏拖拽、虚拟滚动。
- 不做 `styles.css` 大重构；只改最终生效块，记录收敛债。

## 2. 任务拆分

### P6-0 审计与计划

| ID | 任务 | 验收 | 验证/证据 | 提交 |
| --- | --- | --- | --- | --- |
| P6-0.1 | 第二轮反馈审计 | UX-017…027；明暗/设置截图；DOM 几何证据；DSH/Cursor 结论；目录能力探测 | `docs/research/uiux-polish-2026-12.md`；`artifacts/p6/audit/`；`artifacts/p6/p6-0-dir-probe.txt` | `docs(p6): audit directory picker and surface polish` |
| P6-0.2 | 计划 + 分支/标签 | 任务、验收、证据、回滚齐全；`phase/6-polish` 建立 | 本文件；tag `p6-start` | `docs(p6): plan polish phase` |

### P6-1 工作区目录选择器

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P6-1.1 | 路径工具 | 纯函数：路径分隔符归一、父级、面包屑、主目录缩写、盘符/UNC 识别；单测覆盖 Windows 正反斜杠、根路径、空值 | `src/zcode/paths.test.ts` | 删除模块与测试 |
| P6-1.2 | 连接层目录 API | `listDirectory(path)` 只返回目录、目录优先排序、限制 500 项；`getSystemInfo()` 返回 home/platform；错误消息可读；断线时明确报错 | 类型检查 + E2E（真实 Server） | revert 单提交 |
| P6-1.3 | 目录选择器 UI | 对话框含面包屑、可编辑路径、快捷入口（主目录/当前工作区/最近工作区）、目录列表、父级、隐藏开关；加载/空/错误态；↑↓/Enter/Backspace/Esc；双击进入 | 组件测试 + 手测截图 | 回退 `DirectoryPicker.tsx` |
| P6-1.4 | 添加工作区集成 | “浏览…”打开选择器；选择后回填路径；显示名称自动取目录名；手动输入仍可用；添加并切换闭环 | UX E2E：浏览→选择 `workspace-two`→添加→切换成功 | 回退对话框集成 |

### P6-2 中性表面与圆角

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P6-2.1 | Token 收敛 | 新增 `--bubble-*`、`--control-*`、中性 `--focus-ring`；圆角尺度 4/8/10/12/16/20；旧 5/6/7px 清理到尺度内 | `styles.css` 最终块；grep 无 5/7px 散落（保留合理 6px 需注明） | revert 单提交 |
| P6-2.2 | 用户气泡与选中面 | 明暗用户气泡中性暖灰 + hairline 内描边 + 16px 圆角；不再使用 `--accent-soft`；侧栏选中态仍弱填充 | 明暗截图；计算样式断言 | 回退 bubble 规则 |
| P6-2.3 | 输入区/模型选择/发送 | 聚焦只改中性边框+中性光环；composer 16px；model select 28px 高/10px 圆角/control 底；发送按钮近黑（暗色近白） | 明暗截图；计算样式断言；视觉基线 | 回退 composer 规则 |
| P6-2.4 | 设置/主按钮 | 添加 Provider、主按钮改近黑/近白；搜索框/Provider 行圆角与边框统一；强调色只保留链接/状态点/文件夹图标 | 设置截图；视觉基线 | 回退设置规则 |

### P6-3 焦点与几何

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P6-3.1 | 加号居中 | 添加工作区按钮 24×24、`padding:0`、图标中心与按钮中心误差 ≤0.5px；焦点环居中 | E2E DOM 几何断言；截图 | 回退按钮规则 |
| P6-3.2 | icon-only 统一 | 24/28px 点击区、`padding:0`、grid 居中；紧凑按钮 focus ring 内收 -2px；触控目标 ≥24px | 组件/E2E 几何检查 | 回退规则 |
| P6-3.3 | 控件几何 | composer actions 垂直居中；model select/send 28/30px；圆角与高度一致；无布局跳动 | 截图 + 计算样式 | 回退规则 |

### P6-4 细节巡检

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P6-4.1 | 侧栏 | 工作区行/文件夹箭头/hover/focus/归档过滤/空态边界一致；图标不偏移 | 明暗截图；手测 Tab | 回退侧栏规则 |
| P6-4.2 | 设置 | Provider 行、搜索框、添加面板、导航选中态、关于/诊断间距与圆角统一 | 设置截图；视觉基线 | 回退设置规则 |
| P6-4.3 | 顶栏/状态栏 | 视图 tabs、主题按钮、模型选择、发送/停止对齐；状态栏不抢视觉 | 截图；计算样式 | 回退规则 |
| P6-4.4 | 浮层 | 右键菜单/确认框/toast 圆角/阴影/边界/键盘一致；不被裁剪 | E2E 打开菜单/对话框；截图 | 回退规则 |
| P6-4.5 | 收敛记录 | 记录仍存在的 CSS 覆盖债与后续建议，不在本阶段大重构 | `experience/log.md` 或审计文档 | — |

### P6-5 回归与收口

| ID | 任务 | 验收 | 验证/证据 | 回滚 |
| --- | --- | --- | --- | --- |
| P6-5.1 | 单测/组件/E2E | 新增路径/选择器测试；UX E2E 覆盖浏览选择、当前会话归档、工作区切换、设置；smoke 不回归 | `pnpm --filter @dcode/ui test`；`e2e-ux.sh`；`e2e-smoke.sh` | 修复或回退增量 |
| P6-5.2 | 视觉与全量回归 | 视觉基线 `--update` 后连续两次零差异；10/10 回归全绿 | `artifacts/p6/final-regression-2026-12-03.txt` | 逐项修复 |
| P6-5.3 | 文档与收口 | status/roadmap/AGENTS/experience/优化记录同步；自评价；合并回 `phase/4-stability`；tag `p6-done` | git log/tag；文档 | 保留分支 |

## 3. 验收标准（G6）

- [ ] 添加工作区可以点选目录：面包屑、快捷入口、目录列表、隐藏开关、键盘、错误态可用；手动输入仍作为兜底。
- [ ] 目录浏览不新增 Server API、不改核心；断线/无权限/大目录有明确反馈。
- [ ] 用户消息气泡在明暗主题下均为中性表面，无大面积青绿。
- [ ] 输入区聚焦不改变色相；模型选择/输入区圆角与高度统一；发送/主按钮为黑白。
- [ ] 工作区“+”图标中心与按钮中心误差 ≤0.5px；icon-only 点击区 ≥24px；focus ring 可见且居中。
- [ ] 单测/构建/smoke/UX E2E/resilience/visual/startup/data/core boundary/doctor 全绿。
- [ ] 视觉基线更新后连续两次零差异；文档/状态/经验/证据同步；无密钥/构建产物入库。

## 4. 测试矩阵

| 层 | 命令 | 覆盖 |
| --- | --- | --- |
| 纯逻辑 | `pnpm --filter @dcode/ui test` | 路径工具、目录过滤、控件几何辅助 |
| 构建 | `bash scripts/build-dcode-ui.sh` | 类型/打包/version.json |
| 功能 E2E | `bash scripts/e2e-smoke.sh` | 主流程不回归 |
| UX E2E | `bash scripts/e2e-ux.sh` | 目录选择、工作区添加/切换、归档、设置、窄屏 |
| 韧性 | `bash scripts/e2e-resilience.sh` | 崩溃兜底/重连/历史恢复 |
| 视觉 | `bash scripts/e2e-visual.sh` | 24 张基线（更新后连续两次） |
| 启动/数据/边界 | `test-startup.sh` / `test-data-tools.sh` / `verify-core-boundary.sh` / `doctor.sh --deep` | 运行环境不回归 |

## 5. 证据与版本控制

- 代码提交：`feat(p6-1): ...`、`style(p6-2): ...`、`fix(p6-3): ...`、`test(p6-5): ...`；每个增量一个提交。
- 文档提交：`docs(p6): ...`；状态更新与代码分开。
- 证据目录：`artifacts/p6/<increment>/`（gitignored），至少包含命令、时间、结果、截图路径。
- 标签：`p6-start`（计划）、`p6-picker`、`p6-surface`、`p6-focus`、`p6-feature-complete`、`p6-done`。
- 失败回滚：每个增量独立提交；优先 `git revert <commit>`；不跨增量混合改动。

## 6. 进度

| 增量 | 状态 | 提交 | 证据 |
| --- | --- | --- | --- |
| P6-0.1 审计 | ✅ 2026-12-03 | 8269db3 | `docs/research/uiux-polish-2026-12.md`；`artifacts/p6/audit/`；`p6-0-dir-probe.txt` |
| P6-0.2 计划 | ✅ 2026-12-03 | 8269db3 | 本文件；tag `p6-start` |
| P6-1.1 路径工具 | ✅ 2026-12-03 | 0bdc04b | `paths.test.ts` 12 通过 |
| P6-1.2 连接目录 API | ✅ 2026-12-03 | 0bdc04b | `projectService.readDirectory`；`directories.test.ts` 6 通过；E2E 日志出现 `project.readDirectory` |
| P6-1.3 目录选择器 | ✅ 2026-12-03 | 0bdc04b | `DirectoryPicker.tsx`；`styles-picker.css`；`artifacts/p6/p6-1-picker/picker-home.png` |
| P6-1.4 添加工作区集成 | ✅ 2026-12-03 | 0bdc04b | UX E2E：浏览→当前工作区→路径编辑→选择→添加/切换 PASS |
| P6-2.1 Token | ✅ 2026-12-03 | f9ffd17 | 中性 focus/bubble/control/hover token；圆角 6/8/10/12/16/20 |
| P6-2.2 用户气泡 | ✅ 2026-12-03 | f9ffd17 | light `rgb(236,235,230)` / dark `rgb(42,43,48)`，16px，inset 内描边 |
| P6-2.3 输入/模型/发送 | ✅ 2026-12-03 | f9ffd17 | composer 2px 中性环；model 30px/10px；send ink/bone；E2E 断言 PASS |
| P6-2.4 设置/主按钮 | ✅ 2026-12-03 | f9ffd17 | light ink / dark bone 主按钮；搜索/Provider 控件中性 |
| P6-3.1 加号居中 | ✅ 2026-12-03 | f9ffd17 | 24×24，DOM cx 245=245；E2E 误差 ≤0.5px PASS |
| P6-3.2 icon-only 统一 | ✅ 2026-12-03 | f9ffd17 | 24px 点击区、padding 0、focus offset 0；toast/close 24px |
| P6-3.3 控件几何 | ✅ 2026-12-03 | f9ffd17 | composer/actions 对齐；模型/发送 30px；E2E 断言 |
| P6-4.1–4.5 细节巡检 | ✅ 2026-12-03 | 1e5b225 | 侧栏弱填充、顶栏 hover、菜单焦点、toast、内容列 880、移动端覆盖 |
| P6-5.1–5.3 回归/收口 | ✅ 2026-12-03 | 本次 docs 提交 | 223 单测；10/10 回归；视觉 24 张连续零差异；本计划 + Gate |

## 7. 自评价

### P6-0 审计与计划

- 做成了什么：把“手写路径/绿色气泡/焦点偏移/模型选择”拆成 UX-017…033，补充 DOM 几何、对比度、DSH/Cursor 证据；确认现有 RPC 可浏览目录。
- 证据：审计文档；明暗/设置截图；目录探测；`p6-start`。
- 与计划的偏差：无。
- 还欠什么/风险：当时尚未实现；标题 tooltip 与 CSS 覆盖链在后续审计中补入。
- 下一步：P6-1。

### P6-1 目录选择器

- 做成了什么：路径工具、`projectService.readDirectory` 适配、单列目录选择器（面包屑/路径编辑/快捷位置/隐藏开关/键盘/错误态/500 显示上限）、添加工作区双模式集成；保留手动输入。
- 证据：223 单测（路径 12 + 目录 6）；UX E2E 通过目录选择器添加第二工作区；Server 日志 `project.readDirectory OK`；`artifacts/p6/p6-1-picker/`；ADR-004。
- 与计划的偏差：优先 `projectService.readDirectory` 而非 `fileService.readdir`（路径规则与 `saveProject` 一致）；500 为客户端显示上限，非服务端截断。
- 还欠什么/风险：无盘符枚举/新建文件夹；超大目录与网络盘仍可能慢；符号链接按逻辑路径保存。
- 下一步：P6-2。

### P6-2 / P6-3 中性表面与焦点几何

- 做成了什么：用户气泡/输入区/模型选择/发送与主按钮去大面积青绿；中性 2px focus ring；圆角 16/10/8；工作区“+”24×24 且图标中心与按钮中心一致；icon-only 点击区 ≥24px；移除重复原生 tooltip。
- 证据：计算样式 light/dark；E2E 断言（气泡中性、半径 16、模型 30/10、加号误差 ≤0.5px、composer 2px 环）；截图 `artifacts/p6/p6-2-surface/`、`p6-3-focus/`。
- 与计划的偏差：P6-2 与 P6-3 共用 `styles.css`，合并为一个提交 `f9ffd17`；焦点环采用不透明中性色而非半透明。
- 还欠什么/风险：品牌青绿仍用于链接/选中文件夹/状态点；大范围视觉基线需重生成（P6-5 完成）。
- 下一步：P6-4。

### P6-4 细节巡检

- 做成了什么：工作区行去掉泄漏边框并改弱填充；active session 统一弱填充；停止按钮 hover 不再变绿；上下文菜单 32px 行高与内收焦点；命令面板 active 加左侧指示条；设置 Provider 焦点内收；内容列统一 880px；补回 ≤900px 移动端覆盖；移除 composer 死附件按钮；元数据字号 +0.5px。
- 证据：明暗截图；`ContextMenu.tsx` 焦点恢复；视觉基线 24 张零差异；e2e smoke/resilience PASS。
- 与计划的偏差：没有做 CSS 大重构；只改最终生效块并在审计文档记录 UX-027 收敛债。
- 还欠什么/风险：`styles.css` 仍有历史重复规则；后续若继续加样式，建议单独 CSS 拆分/合并任务。
- 下一步：P6-5 回归与收口。

### P6-5 回归与收口

- 做成了什么：223 单测；构建；smoke/UX E2E/resilience/visual/startup/data/core boundary/doctor 全绿；视觉基线更新并连续两次零差异；文档同步；合并回 `phase/4-stability`，tag `p6-done`。
- 证据：`artifacts/p6/final-regression-2026-12-03.txt`；`docs/visual-baseline.json`；`docs/phase-6-gate.md`。
- 与计划的偏差：以最终 10 项回归为准；视觉基线 24 张全部重新生成（颜色 token 变化影响全部截图）。
- 还欠什么/风险：G4 时间门控仍到 2026-12-17；目录选择器无盘符枚举/新建文件夹；CSS 覆盖债保留。
- 下一步：继续 dogfooding；2026-12-17 后做 G4 最终回归并合并 `main`。
