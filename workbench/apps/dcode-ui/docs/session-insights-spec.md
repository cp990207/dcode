# Session Insights UI 行为规格

## 范围

本规格覆盖 dcode 对话页的会话洞察浮层、子 Agent 入口、任务摘要和上下文时间线。ZCode Agent 核心与 V4 协议不在修改范围内。

## 状态所有权

- `SessionView`：V4 实时快照，拥有当前用量、plan、subagents、rows、revision/logEpoch。
- `useZCodeSession.insights`：只读持久查询结果，拥有 loading/error/messageCount/requests/todos/composition。
- 组件本地状态：浮层开合、分区折叠、图表 hover/selection、TaskDock 展开。
- 纯函数：`sessionInsights.ts` 负责持久快照归一化、请求 delta、组成映射、子 Agent 合并与任务计数。

## 浮层

- 触发器：底部上下文环；顶栏子 Agent 按钮可打开同一浮层并聚焦子 Agent 分区。
- 结构：环境 → 上下文 → 子 Agent；每区标题可折叠，子 Agent 区显示总数徽标。
- 尺寸：桌面宽 360px，窄屏最大 `calc(100vw - 16px)`；锚定触发器上方，空间不足时钳制到视口内。
- 关闭：Esc、外部 pointerdown；Esc 后焦点返回触发器；IME composition 期间不处理 Esc。
- 空态：当前用量为 0 且无请求时不渲染上下文卡片；无子 Agent 时不渲染子 Agent 分区。

## 上下文卡片

- 头部：`已用 / 上限 tokens`、百分比一位小数、右箭头。
- 组成条：系统、工具、用户、注入、技能、助手、工具结果七段；无细类别时回退系统/工具/消息三组。
- 增量图：最近 20 个真实模型请求；第一个请求仅作 baseline；正增量按 token 桶堆叠，纯净减少画底部红线。
- 脚注：工具调用、命令运行、技能加载、子 Agent；点击折叠/展开卡片主体。
- 时间线按钮：打开上下文标签页。

## 子 Agent

- 列表合并 `subagents.running`、`subagents.ended` 与当前行窗口，按 childSessionId 优先去重。
- 状态：running/success/failed/cancelled；running 每秒更新耗时，结束项显示耗时。
- 点击有 childSessionId 的行调用现有 `openSession`；无 ID 的行不可点击。
- 顶栏 island 只统计 running/attention，不把已结束项计入运行数。

## 任务摘要

- 数据优先 `plan.items`，缺失时使用持久 `todos`。
- 计数顺序：已完成、进行中、待办；零计数省略，U+2002 + `·` 连接。
- 默认折叠；空列表完全不渲染；展开列表最多 180px 内部滚动。

## 上下文时间线

- 新标签页“上下文”，与对话/轨迹/能力并列。
- 控制：Step/Turn、Total/Delta、总览；至少支持键盘左右选择与 Home/End。
- 每柱对应真实 step-finish 请求；Turn 模式按产品轮次聚合。
- Total 显示 input/output/cache 桶；Delta 显示相邻请求净变化和有符号正负堆叠。
- 点击柱固定详情，显示请求时间、input/output/reasoning/cache 与同消息工具摘要。
- 无数据时显示“发起一轮对话后，这里会展示每次模型请求的上下文构成”。

## 非功能要求

- 不修改 `workbench/.work/zcode` 核心、Server、共享协议。
- 不为洞察读取拉起 Agent；`readSession` 使用 `existing-only`。
- 所有数字使用 tabular-nums；长文本 ellipsis；390px 无横向页面溢出。
- 所有动画尊重 `prefers-reduced-motion`。
- 测试不得弱化既有断言；视觉基线更新必须有意且逐张审查。
