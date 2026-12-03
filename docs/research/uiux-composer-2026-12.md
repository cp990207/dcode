# 输入区与浮层细节审计（Phase 7，2026-12-03）

> 输入：用户第三轮试用反馈 + 两张 DSH 参考截图。
> 目标：把“输入框一点就高亮、上下文面板像一块内嵌大盒子、模型选择像原生控件、关于页版本停在 P4”这几类问题拆成可验证的改造项。
> 结论先行：保留 Phase 5/6 的中性色与圆角体系；把输入区焦点改为**无高亮**；把上下文与模型选择改为**锚定浮层**；模型菜单采用 DSH 的两级结构（模型 / 推理等级）；版本推进到 **0.7.0** 并在“关于”中显示阶段。

## 1. 用户反馈与参考图

| 反馈 | 现状 | 目标 |
| --- | --- | --- |
| 输入框一点击边框就变，感觉不协调 | `.composer:focus-within` 增加 2px 中性环 + 阴影 | 点击/聚焦不改变边框与阴影，只保留光标 |
| 上下文不要点击后上方出现一个“框”，参考 DSH 截图 | 内嵌 `.context-panel` 占满内容列，向上推挤会话 | 锚定在状态栏触发器的浮动卡片，264px、16px 圆角、分段条 + 三行图例 |
| 模型选择简陋，参考 DSH 截图 | 原生 `<select>`，无推理等级，系统菜单样式不可控 | 触发器显示“模型 + 档位 + chevron”；浮层两级：模型 / 推理等级 → 列表勾选 |
| 关于里还是 P4 的版本 | `@dcode/ui` 版本 `0.4.0` | `0.7.0`，并在关于页显示产品阶段 |

参考图 A（上下文浮层）关键读数（按 DSH CSS 与 2x 截图交叉核对）：

- 卡片：约 264px 宽、12px 内边距、16px 圆角、hairline 描边、prominent 阴影；深色底约 `#26272a`。
- 头部：`上下文已用`（tertiary）+ `5%`（primary, 500）+ 右侧 `~51.9K / 1M`（primary, 500, tabular）。
- 分段条：4px 高、全圆角、1px 间隙；系统提示词=灰、工具定义=紫、对话消息=蓝。
- 图例行：8px 色块（2px 圆角）+ 标签（secondary）+ 右侧 token 数（primary）；行高约 28px。
- 数值带 `~`，表示启发式估算，不是 provider 精确计量。

参考图 B（模型菜单）关键读数：

- 根菜单两行：`模型` / `推理等级`，右侧当前值 + 12px chevron；行高约 34px，卡片 16px 圆角。
- 触发器：`DeepSeek V4.1 Flash Max` + 向上 chevron；模型名与档位分色（primary / caption）。
- 第三行“启用智能体团队协作”是 DSH 的 Agent Team 能力，ZCode 协议当前没有对应的会话级开关，**本阶段不伪造该功能**。

DSH 源码对照：

| 文件 | 可复用结论 |
| --- | --- |
| `references/dsh/packages/client/ui-conversation/src/client/skeleton/ContextMeter.tsx` | 触发器为 14px 环形进度 + 百分比；浮层头部/分段条/三行图例；分段宽度按组成比例分配；无数据时只画单段总量 |
| `.../ContextMeter.module.css` | 面板 264px、12px padding、16px 圆角、`menu` 表面、4px bar、8px swatch、12px 字号 |
| `references/dsh/packages/client/ui-model-selection/src/client/ModelSelect.tsx` | 两级 Pane（root / model / effort）；根行 label + value + chevron；列表勾选；Escape 先返回再关闭 |
| `.../ModelSelect.module.css` | 触发器 28px 高、13px 字号；根行 34px；卡片 4px padding、16px 圆角；选中用尾部 check 而非填充 |

## 2. 当前实现与差距

| 编号 | 位置 | 现状 | 差距 |
| --- | --- | --- | --- |
| UX-034 | `styles.css` `.composer:focus-within` | 聚焦时 `border-color` + `0 0 0 2px var(--focus-ring)` | 用户明确要求“不要触发高亮”；视觉上像输入框被选中 |
| UX-035 | `App.tsx` / `ContextPanel.tsx` | `showContext` 为 true 时在会话流上方渲染整块面板 | 不是锚定浮层；占内容宽度、推挤会话、层级不清 |
| UX-036 | `zcode/context.ts` | 展示 7 类原始 source + 字符数 + 百分比 | 没有 DSH 的三类语义分组、token 估算与分段条 |
| UX-037 | `App.tsx` `Composer` | 原生 `<select>`（30px、系统下拉） | 系统菜单不可控；无模型展示名；无档位 |
| UX-038 | 同上 | 无推理等级入口 | 协议已支持 `thought` / `thoughtLevels`，UI 未暴露 |
| UX-039 | 同上 | 触发器只有模型 id | 没有“模型 + 档位 + chevron”的触发器语义 |
| UX-040 | `package.json` / `AboutPanel.tsx` | 版本 `0.4.0`；关于页只有版本/commit/环境 | 用户误读为“P4 版本”；没有产品阶段 |
| UX-041 | `scripts/e2e-ux.mjs` / 视觉基线 | 无输入焦点、上下文浮层、模型菜单断言 | 改造后需要可回归的几何/结构证据 |

## 3. 设计决策

1. **输入区零高亮**：`.composer` 的边框、背景、阴影在 `:focus-within` 前后完全一致；不保留“键盘焦点环”。输入框本身仍有光标，发送按钮仍有 `:focus-visible`，可达性不受影响。E2E 直接比较聚焦前后的 computed style。
2. **浮层而非内嵌面板**：上下文与模型菜单都用 `position: fixed` 锚定触发器上方 8px，宽度 264px，`z-index` 高于内容；点击外部/Esc 关闭，关闭后焦点回到触发器。
3. **上下文三类分组**：把 7 个 source 归并为
   - 系统提示词：`system_prompt`、`meta_user_context`、`skills`、`tool_prompt`
   - 工具定义：`system_tool_schemas`、`mcp_tool_schemas`
   - 对话消息：`messages`

   总量用 provider 的 `usedTokens`；各组的 token 数按字符占比分配，显示为 `~` 近似值。分段条总长度仍等于真实占用百分比，只有内部分配是启发式。没有 breakdown 时退回单段总量，不伪造三行。
4. **模型菜单两级**：根面板只放“模型 / 推理等级”两行；点击进入列表，勾选当前值；`Escape` 先返回根面板，再关闭。模型切换传空 `thought`，由核心为目标模型选择默认档位；档位切换传当前 provider/model + 目标 `thought`。
5. **不伪造团队开关**：ZCode 协议没有 Agent Team 会话开关；第三行不实现，避免“看起来能点但无效”。若未来核心提供投影，再按同一菜单扩展。
6. **版本与阶段**：`@dcode/ui` 升到 `0.7.0`；`package.json` 增加 `dcode.phase` 元数据，构建写入 `version.json`，关于页展示“产品阶段”。以后每个 Phase 只改一处。
7. **视觉边界**：图表色只出现在 4px 分段条与 8px 色块；菜单主体仍是中性表面；强调色不回到大面积色块。

## 4. 验收与证据

| 项 | 验收 | 证据 |
| --- | --- | --- |
| 输入焦点 | 聚焦前后 border-color / box-shadow 完全相同 | UX E2E computed style 断言 |
| 上下文浮层 | 打开后 3 行图例、分段条、头部百分比；位置在触发器上方；Esc/外点关闭 | UX E2E + 视觉基线 |
| 模型菜单 | 根面板两行；模型列表可切换；档位列表可切换；触发器同步 | 单测 + UX E2E + 视觉基线 |
| 关于 | 显示 `v0.7.0` 与 `Phase 7` | 单测 + UX E2E |
| 回归 | 10/10 PASS；视觉基线零差异 | `artifacts/p7/` |

## 5. 风险与限制

1. **token 分组是估算**：ZCode 只返回字符数；按占比分配总量，`~` 明示近似。若未来核心返回分组 token，可直接替换。
2. **模型展示名**：协议没有 displayName；用 `formatModelLabel` 把 id 转成可读标签（如 `deepseek-v4-pro` → `DeepSeek V4 Pro`），未知 id 保持原样并保留 title。
3. **浮层定位**：使用 `getBoundingClientRect` + fixed 定位；窗口 resize/滚动时重新计算；极端窄屏（<300px）下宽度收敛到 `calc(100vw - 16px)`。
4. **原生 select 移除**：旧 E2E/视觉基线会变化，需要一次性更新；`?panels=1` 夹具改为浮层预览。
5. **第三行团队开关**：不实现，属于能力缺口而非视觉遗漏；在 Gate 文档中记录。
