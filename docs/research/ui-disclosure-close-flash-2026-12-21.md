# 披露关闭瞬间回闪：根因与统一修复（2026-12-21）

## 用户反馈

dcode `0.18.0` 中，工具调用或思考过程展开后再关闭，会出现一次极短的整块内容回闪。用户要求确认其他按钮/窗口是否同样受影响，并统一修复。

## 根因

问题集中在共享组件 `workbench/apps/dcode-ui/src/app/AnimatedDisclosure.tsx`：

1. 关闭时使用 Web Animations API 将 `height` 动画到 `0`、`opacity` 动画到 `0`。
2. 动画选项没有 `fill`，默认值为 `none`。动画 `finish` 后，最后一帧不再参与计算样式。
3. `onfinish` 通过 React state 延迟卸载节点。在 state 提交前，元素回到 `height:auto`、`opacity:1` 的自然样式。
4. `data-animating="true"` 的 `overflow:hidden` 只能裁剪内容，不能把 `auto` 高度限制为 `0`，因此浏览器可能绘制一帧完整内容，随后节点才卸载。

这不是工具或思考的数据问题，也不是整个应用窗口被重新打开；视觉上像“整个展开窗口闪一下”。

## 复现证据

在修复前的 UX E2E 中，于 WAAPI `finish` 事件同步采样，思考披露出现以下两帧：

```text
open=false, animating=true, finished=true
height=224.515625, opacity=1, animations=0
```

随后节点才 detached。该输出直接证明“动画结束后自然高度/透明度恢复，React 尚未卸载”的时序，而不是截图误判。

## 受影响范围

| 表面 | 接入点 | 退场机制 | 结论 |
| --- | --- | --- | --- |
| 工具组 | `ToolCall.tsx` 的 `ToolGroup` | `AnimatedDisclosure` | 同一根因 |
| 单张工具卡 | `ToolCall.tsx` 的 `ToolCard` | `AnimatedDisclosure` | 同一根因 |
| 思考过程 | `ReasoningMessage.tsx` | `AnimatedDisclosure` | 同一根因 |
| 桌面侧栏 / 移动遮罩 | `styles-modern.css` | CSS transition + 延迟 `visibility`，节点不卸载 | 无同一竞态 |
| 模型 / 模式 / 上下文 / 状态栏浮层 | portal 或条件渲染 | 打开后直接卸载，无退场 WAAPI | 无同一竞态 |
| 命令面板 / 帮助 / 确认框 | 条件渲染 | 直接卸载，无退场 WAAPI | 无同一竞态 |
| 计划 / Provider 模型 / 代码 / 大 diff / 后台输出 | 条件渲染 | 直接卸载，无退场 WAAPI | 无同一竞态 |
| Toast | 仅入场动画 | 直接卸载 | 无同一竞态 |

## 审查中发现的同类窗口问题

Phase 24 的输入区 `:focus-within` 上浮使用 `transform`，会为 `position:fixed` 后代建立包含块。模型菜单和模式菜单虽然使用视口坐标，但节点仍位于 composer 内，因此实际渲染会相对输入框偏移。修复前 UX 采样到模型菜单 `gap=53px`、右边界 `1504px`（视口仅 `1280px`），确认是真实布局回归。

统一新增 `OverlayPortal`，将模型菜单、模式菜单、确认框、侧栏右键菜单和添加工作区对话框挂载到 `document.body`；SSR 无 `document` 时保留内联回退。这样侧栏抽屉的 `transform` 也不会再裁剪或偏移这些窗口。`usePopoverPosition` 同时在打开时重新计算，并短暂跟随动画中的锚点，避免应用/输入区入场位移造成首帧位置偏差。

## 修复策略

在共享 `AnimatedDisclosure` 内修复，而不是逐个业务组件打补丁：

- 关闭动画使用 `fill: "forwards"`，让 `height:0` / `opacity:0` 在 `finish` 后持续生效，直到 React 卸载节点。
- 展开动画继续保持 `fill: "none"`，避免动画结束后把流式内容锁死在固定像素高度。
- 保留快速反切时读取当前高度/透明度并取消旧动画的逻辑。
- 保留 reduced motion 直接切换、收起后 DOM 不存在、`inert` / `aria-hidden` 与动画外 `overflow:visible` 的契约。

## 回归验证

UX E2E 增加逐帧 `requestAnimationFrame` 追踪，并在 WAAPI `finish` 事件中同步采样，覆盖：

- 思考过程关闭；
- 工具卡关闭；
- 工具组关闭；
- 工具卡快速关闭再展开；
- reduced motion 下立即展开/卸载；
- 退场期间 `inert` / `aria-hidden` / `overflow:hidden`；
- `finish` 后、React 卸载前不得出现 `height > 1` 或 `opacity > 0.01` 的回闪帧。

打包成品验收额外覆盖工具卡/工具组关闭逐帧采样、模型/模式菜单锚点与确认框全屏遮罩，避免只在开发服务器中通过。

最终命令与结果记录在 Phase 24 Gate 更新与独立验收证据中。
