# UI/UX 优化记录（Phase 5 → Phase 6）

> 目的：把已经落地的界面优化、设计判断和验证证据沉淀下来，避免“改过但不知道为什么改”，也给后续打磨提供基线。
> 范围：`workbench/apps/dcode-ui` 的侧边栏、顶栏、会话区、输入区、设置页与交互原语。
> 原则：保留暖纸/墨色/青绿强调的品牌基调；优化层级、密度、边界与反馈，而不是换一套皮肤。

## 1. 起点：用户反馈与问题拆解

2026-12-03 用户实际试用后指出三类问题：

1. **归档入口缺失**：聚焦会话右侧没有归档按钮，只有非聚焦行 hover 才出现。
2. **工作区不可管理**：工作区只是静态行，不能展开/创建，会话也没有嵌套在工作区下。
3. **设置与视觉简陋**：设置是长滚动页，图标是文字符号，边框/布局缺少层次；但配色获得肯定。

拆解为 `UX-001…UX-016`（见 [uiux-audit-2026-12.md](research/uiux-audit-2026-12.md)），并明确非目标：不改 ZCode 核心、不新增 Server API、不复制 DSH 源码、不改变色相。

## 2. 已落地的优化

### 2.1 侧边栏：从“列表”变成“工作区树”

- 工作区是容器：可展开/折叠，行内有文件夹图标、默认标签、新建会话、工作区菜单。
- 会话嵌套在工作区下：单行 32px，标题优先；hover / 键盘 focus / 右键三条路径都能重命名、归档、复制。
- **当前会话也可归档**：激活行常显归档与重命名，不再需要先切到别的会话。
- 归档当前会话后自动切到下一个会话；没有会话则新建，避免主视图悬空。
- 已归档分组可展开、恢复；运行中会话归档先确认并请求停止。
- 状态点：`pending > running > error > idle`，等待审批/运行中/失败在侧栏即可辨认。
- 添加/切换/重命名/移除工作区；路径经当前连接的 `projectService` 校验；注册表写入 localStorage。
- 切换工作区时重建连接并显式关闭旧 WebSocket；旧回调不会污染新工作区列表。
- 新建但尚未进入 sessions-index 的空白会话，用乐观占位行保证“当前会话可见”。

关键实现：

| 文件 | 作用 |
| --- | --- |
| `src/zcode/workspaces.ts` | 路径归一化/比较、合并 Server 工作区、增删改、持久化容错 |
| `src/zcode/connection.ts` | 可变 workspace、`ensureWorkspace`、旧 socket 关闭 |
| `src/app/useZCodeSession.ts` | 按活动工作区重建客户端、generation guard、工作区 API |
| `src/zcode/sessionStatus.ts` | 会话状态优先级 |
| `src/app/Sidebar.tsx` | 工作区树、会话行、菜单、添加/重命名/移除、已归档分组 |

### 2.2 设置：从长滚动页变成独立导航空间

- 设置成为独立页面：左侧“模型与 Provider / 关于 / 诊断”，右侧独立滚动；设置页隐藏会话视图 tabs。
- 顶栏显示“设置”标题与副标题，提供“返回对话”；`Ctrl+,` 可直达。
- Provider：搜索、分隔行、状态点、展开详情、内联更新 Key、添加面板；窄屏单列。
- 关于：definition list 展示 UI 版本、构建 commit、核心 commit、协议与运行环境。
- 诊断：工具栏、事件预览、空态；保留复制/下载/清空。
- `≤768px` 导航转为横向条，内容不再被 276px 侧栏挤窄。

关键实现：`src/app/SettingsPanel.tsx`、`AboutPanel.tsx`、`DiagnosticsPanel.tsx`。

### 2.3 视觉系统：统一表面、边界和控件

- 侧栏 276px、顶栏 52px、会话内容列 880px；行高 32px。
- 引入 hairline 边框（`color-mix` 半透明）与两级阴影；会话行选中用弱填充，不再用“卡片边框”。
- 统一圆角：小控件 6px、面板 10px、输入区 14px；控件高度 26/30px。
- 全部文字符号替换为手写 SVG `Icon`（16px，`currentColor`）：主题、关闭、发送、停止、折叠、复制、归档、文件夹、搜索等。
- 顶栏视图 tabs 右置；移除无功能的 `⋯`；composer 的加号/发送/停止改为一致图标按钮。
- 保留暖纸底、墨色文字、青绿强调；强调色只用于主操作、链接和状态，不铺大面积表面。

关键实现：`src/components/Icon.tsx`、`src/styles.css`（Phase 5 段）。

### 2.4 交互反馈：让操作“有回应、可撤销、可键盘抵达”

- `ConfirmDialog`：归档运行中会话、移除工作区等中断性操作显式确认；Esc 关闭，默认焦点安全。
- `ContextMenu`：会话/工作区右键菜单；外点/Esc 关闭；方向键移动焦点；危险项红色。
- `Toast`：归档、恢复、重命名、移除、复制成功/失败反馈；2.6s 自动关闭，可手动关闭。
- 键盘：会话行 Enter/Space 打开、F2 重命名、Shift+F10 打开菜单；`Ctrl+B` 折叠侧栏、`Ctrl+,` 设置、`Ctrl+N` 新建。
- 触屏/无 hover 设备：操作按钮常显（`(hover:none)`），不依赖 hover。
- 剪贴板失败时有兜底并给出错误 toast，不静默失败。

关键实现：`src/components/ConfirmDialog.tsx`、`ContextMenu.tsx`、`Toast.tsx`、`src/app/App.tsx`。

## 3. 设计判断与取舍

1. **树优先于卡片**：工作区是容器，会话是叶子；用缩进和行高表达层级，而不是给每项加卡片边框。
2. **当前项必须有操作**：hover 才出现的操作对键盘/触屏不可达；激活行常显归档/重命名，其他行 hover/focus 显示。
3. **选中用弱填充，不用强调色**：避免侧栏变成“绿色高亮条”；强调色留给主操作与状态。
4. **设置独立成页**：设置不是会话的一种视图，顶栏语义应与内容一致。
5. **统一控件原语**：图标、按钮、输入、菜单、对话框共享尺寸/圆角/焦点规则，减少“拼装感”。
6. **视觉基线分两步**：结构与交互先落地，最后一次性更新基线并人工审阅，避免回归噪音掩盖真实变化。
7. **不新增 Server API（Phase 5）**：多工作区通过现有 `projectService` 能力在 UI 层实现；需要目录浏览时另立 Phase 6 任务与 ADR/边界评估。

## 4. 验证证据

| 项 | 结果 | 证据 |
| --- | --- | --- |
| 单元/渲染测试 | 31 文件 / **205 通过** | `pnpm --filter @dcode/ui test` |
| 构建 | 成功；`version.json` 对应 HEAD | `bash scripts/build-dcode-ui.sh` |
| 功能冒烟 | PASS | `bash scripts/e2e-smoke.sh` |
| UX E2E | PASS（归档/恢复、工作区增删切、右键、设置导航、窄屏） | `bash scripts/e2e-ux.sh`；`artifacts/p5/ux-e2e/` |
| 韧性 | PASS | `bash scripts/e2e-resilience.sh` |
| 视觉 | 24 张基线零差异（更新后连续两次） | `bash scripts/e2e-visual.sh`；`docs/visual-baseline.json` |
| 启动/数据/边界/体检 | 全 PASS | `test-startup.sh`、`test-data-tools.sh`、`verify-core-boundary.sh`、`doctor.sh --deep` |
| 汇总 | **10/10 PASS** | `artifacts/p5/final-regression-2026-12-03.txt` |

关键提交：

- `49a7187` 工作区模型
- `1a61d37` 工作区连接切换
- `fb31c0f` 侧栏树与当前会话归档
- `6b3e1ac` 设置页信息架构
- `065fc46` 视觉系统与交互细节
- `bded4ec` UX E2E 与选择器隔离
- `f23dc2d` 视觉基线更新
- `5948900` / `80203e6` Phase 5 收口文档与 Gate

## 5. 自评价

**做得好**

- 用户提出的三个核心问题都有闭环：当前会话可归档并自动切换；工作区可创建/展开/管理；设置与图标体系重建。
- 交互不只修“可见 bug”，还补了键盘、右键、触屏、确认、toast 四条路径。
- 所有增量有独立提交、测试/截图证据和回滚点；最终回归 10/10。

**不足**

- 视觉统一是“追加覆盖”式 CSS，`styles.css` 体积和重复规则偏大，后续细节打磨容易被旧规则反噬。
- 工作区添加仍要求手写 Server 绝对路径，不符合日常使用直觉。
- 用户消息气泡使用 `--accent-soft`，在明暗主题下都偏绿，大面积色块显得廉价。
- 焦点/几何仍有细节问题：工作区“+”按钮的焦点框看起来不居中；模型选择与输入聚焦的质感不够。
- 右键菜单暂无子菜单/多选；toast 位置固定；侧栏宽度不可拖拽。

这些不足直接构成 Phase 6 的输入。

## 6. 2026-12-03 第二轮用户反馈（Phase 6 起点）

| 反馈 | 判断 | Phase 6 方向 |
| --- | --- | --- |
| 新增工作区要手写路径，不合理；应该有文件夹选择框 | 浏览器无法直接选 Server 主机目录，需要目录浏览能力 | 服务端目录浏览 API + 前端选择器（面包屑、快捷入口、搜索、键盘） |
| 暗色/亮色下“我的输入框”是绿色，不好看；高级感一般是黑白灰 | 定位为用户消息气泡 `.bubble` 使用 `--accent-soft`；不是 composer 本身 | 用户消息气泡改中性表面；强调色退出大面积色块 |
| 模型选择和输入框聚焦有点廉价；不要变色；来点圆角 | 焦点色偏青绿、圆角偏小、控件边界不统一 | 中性 focus ring；统一 10/12px 圆角；模型选择/输入区层级重做 |
| 鼠标放到工作区“+”上，黑色焦点框不在正中心，偏移 | 图标按钮尺寸/内边距/outline-offset 共同导致 | 固定 24/26px 方形点击区、图标居中、`outline-offset` 统一 |
| “这样的细节还有很多” | 需要系统性巡检，而不是逐条打补丁 | 建立 micro-detail 巡检清单与视觉基线 |

> 详细任务拆分见 [plans/phase-6-polish.md](../plans/phase-6-polish.md)。

## 7. Phase 6 第二轮打磨（2026-12-03）

在 Phase 5 基础上继续处理用户第二轮反馈：

- **目录选择器**：添加工作区支持“浏览…”；面包屑、可编辑路径、主目录/当前工作区/最近工作区、目录列表、上一级、隐藏开关、键盘导航、加载/错误/空态；复用现有 `projectService.readDirectory`，不新增 Server API、不改核心（ADR-004）。
- **中性表面**：用户消息气泡从 `--accent-soft` 改为暖灰 `--bubble-bg` + hairline 内描边；输入区聚焦改为不透明中性 2px 环，不再青绿；模型选择 30px 高/10px 圆角/中性 control 底；发送与主按钮改 ink/bone。
- **焦点与几何**：工作区“+”24×24、padding 0，图标中心与按钮中心误差 0；去除重复 `title` 原生 tooltip；icon-only 点击区 ≥24px；上下文菜单/命令面板/Provider 列表焦点内收可见。
- **细节**：工作区行去泄漏边框、active 改弱填充；停止按钮 hover 不再变绿；内容列统一 880px；补回 768px 移动端覆盖；移除 composer 死附件按钮；元数据字号提升 0.5px。
- **验证**：223 单测；UX E2E 覆盖目录选择器/中性气泡/焦点几何；smoke/resilience PASS；视觉 24 张更新后连续两次零差异；核心边界/启动/数据/doctor 全绿。
- **详细**：[Phase 6 计划](../plans/phase-6-polish.md)、[Phase 6 Gate](phase-6-gate.md)、[细节审计](research/uiux-polish-2026-12.md)。

## 8. Phase 7 第三轮打磨：输入区与浮层（2026-12-03）

第三轮反馈集中在“高频触点的质感”，不是配色：

- **输入区去高亮**：点击输入框不再改变边框/阴影；`.composer:focus-within` 与默认态使用同一组 `border-color`/`box-shadow`，光标是唯一提示。E2E 直接比较聚焦前后的 computed style。
- **上下文浮层**：状态栏改为 14px 环形进度 + 百分比；点击打开 264px 锚定浮层（16px 圆角、hairline、prominent 阴影）。浮层内是“上下文已用 X% + ~used / max”、4px 分段条、三行图例（系统提示词/工具定义/对话消息，灰/紫/蓝），底部一行缓存与累计。7 个核心 source 归并为三组，组内 token 按字符占比分配（`~` 明示近似）。
- **模型菜单**：原生 `<select>` 替换为“模型 + 档位 + chevron”的触发器；浮层根面板两行（模型/推理等级），下钻到分组模型列表或档位列表，尾部 check 标记当前值；Escape 先返回根面板再关闭。模型切换传空 `thought` 由核心选目标默认档位；档位切换传当前模型 + 目标 `thought`。修复了旧 `switchModelConfig` 缺少 `baseRevision` 导致的 `proto.invalidPayload`。
- **关于**：UI 版本 0.7.0；`package.json` 的 `dcode.phase` 经构建写入 `version.json`，关于页显示“产品阶段”。
- **不伪造能力**：DSH 的“启用智能体团队协作”开关在 ZCode 协议中没有对应项，未实现。
- **视觉门禁**：新增上下文/模型菜单 8 张目标（共 32 张）；比较从字节哈希改为解码像素 + ±2 AA 容差，解决圆角/阴影 1–2 LSB 抖动。

关键实现：

| 文件 | 作用 |
| --- | --- |
| `src/app/ContextPopover.tsx` | 环形触发器 + 锚定浮层 |
| `src/zcode/contextGroups.ts` | 7 源 → 3 组 + token 分配 |
| `src/app/ModelMenu.tsx` | 两级模型/档位菜单 |
| `src/lib/modelLabel.ts` | 模型 id/档位可读标签 |
| `src/components/usePopoverPosition.ts` | 触发器上方 fixed 锚定 + 整数化 |
| `src/styles-menus.css` | 浮层/菜单 token 与样式 |
| `scripts/e2e-visual.mjs` | 像素比较 + AA 容差 |

验证：236 单测；UX E2E 覆盖输入焦点恒定、上下文结构/锚定、模型/档位切换、关于 0.7.0；smoke/resilience PASS；视觉 32 张通过；启动/数据/核心边界/doctor 全绿；最终回归 **10/10 PASS**。证据 `artifacts/p7/`。

关键提交：`c17e633`（输入）、`e43cbc7`（上下文）、`0eac1a2`（模型）、`52d6f6c`（关于）、`e4aef81`（视觉稳定化）。

**自评价**：参考图还原 9.5、交互 9.0、代码 8.5、测试 9.5、文档 9.5，总体 **9.2/10**。扣分项：模型列表无搜索；token 分组为近似；旧 CSS 规则未清理；团队开关无协议能力。

## 9. Phase 24 UI 视觉与交互现代化（2026-12-21）

- **设计来源**：用户认可的 Cheso dcode 改版稿；保留现有信息架构与 Phase 23 工具真实状态，不把原型演示按钮带进生产。
- **表面与语义色**：新增最终样式层 `styles-modern.css`，暗色改为四档冷调石墨灰，浅色改为冷灰白；薄荷绿只表示成功，蓝紫表示选中/焦点/进行中，warning/danger 保留真实语义。浅色文字与语义色对比度均达到 WCAG AA。
- **细节**：顶栏标题 16px、工具卡 12px 圆角、发丝边框、等宽数字；工具组/单卡收起态继续保留可读摘要。
- **动效**：应用与最新轮消息短入场、页签滑动下划线、侧栏桌面平滑折叠、移动遮罩淡入淡出、composer 焦点 2px 上浮 + 3px 柔光、工具/思考 260ms 高度披露、工具活动→成功一次高亮、复制反馈与回到底部淡入。
- **披露契约**：`AnimatedDisclosure` 初始 SSR 与收起卸载语义不变；浏览器关闭时延迟 260ms 卸载，退场期间 `inert`/`aria-hidden`；快速反切从真实中断高度继续。
- **明确取代**：Phase 7 的“输入区聚焦零高亮”被本轮用户认可的新设计取代，UX E2E 改为验证边框、柔光和上浮反馈；reduced motion 下仍无位移/循环。
- **验证**：UI 70 文件 / 535 单测、类型检查与生产构建通过；smoke 500 轮 60fps；UX、视觉 96 张、Lint、核心边界、桌面七项与独立验收结果见 [Phase 24 Gate](phase-24-gate.md)。

## 10. 相关文档

- [Phase 5 计划](../plans/phase-5-uiux.md)
- [Phase 5 Gate](phase-5-gate.md)
- [UI/UX 审计](research/uiux-audit-2026-12.md)
- [Dogfooding 台账](../progress/dogfooding.md)
- [经验日志](../experience/log.md)
