# 桌面外壳滚动与启动遮罩调研

- 日期：2026-12-07
- 范围：dcode UI 应用外壳、Electron 启动 splash、portable NSIS 解压提示
- 约束：ZCode Agent 核心与 `references/` 只读；产品版本保持 `0.13.0`

## 1. 用户反馈

1. 任务运行后窗口右侧出现两条垂直滚动条，感觉整个页面都在滚动。
2. 启动时“初始化环境”提示像有两个页面。
3. 启动初始化框不能稳定保持置顶。

## 2. 滚动问题证据

- 应用外壳使用 `html/body/#root { height:100% }` + `.app { height:100% }`，但没有锁定根滚动容器；`.conversation` 自己是 `overflow:auto` 的滚动区。
- 用户截图右侧同时出现两条滚动轨道：一条属于对话区，另一条只能来自 document/body 滚动层。
- 用真实 dcode Server、mock Provider 和工具调用复现后，正常内容下 `.conversation` 的 `scrollHeight === clientHeight`，根容器也没有溢出；这排除了“对话区必然溢出”的解释。
- 外壳缺少 `overflow:hidden` 边界时，任意子像素舍入、临时运行态高度或焦点滚动都可能把 1px 溢出传播到 document，形成第二条滚动条。修复应放在应用外壳边界，而不是逐个工具卡打补丁。

### 方案比较

| 方案 | 结论 |
| --- | --- |
| 仅给 `.conversation` 加 `overflow:hidden` | 拒绝：长会话将无法滚动 |
| 逐个工具卡限制高度 | 拒绝：无法覆盖未来运行态组件，且用户截图中的工具卡本身没有撑满视口 |
| 锁定 `html/body/#root` 与 `.app` 滚动，对话区继续 `overflow:auto` | **采用**：单一滚动所有者，外壳永不成为第二滚动页面 |
| 对话区增加 `overscroll-behavior:contain` | **采用**：滚到边界时不把滚轮事件继续传给外层 |

## 3. 启动遮罩问题证据

- portable 先由 electron-builder 的 NSIS 模板显示 150×57 的 `BgImage` 解压提示，再由 Electron 显示 560×430 的阶段 splash；用户看到的是两个连续但风格不同的启动表面。
- NSIS `BgImage` 模板没有设置 `HWND_TOPMOST`，不能保证始终覆盖其他窗口。
- Electron splash 已配置 `alwaysOnTop:true`，但只使用默认层级；可以提升到 `screen-saver` 层级并在显示时重新置顶、聚焦，降低被其他窗口覆盖的概率。
- portable 的 `splashImage` 配置无法在 electron-builder 26.18.0 中注入自定义 NSIS 置顶命令：`NsisTarget` 的 portable 分支固定读取 stock `portable.nsi`，且 `nsis.include` 只在非 portable 分支生效；为本轮问题修改 `node_modules` 模板或重写 portable 打包器都不值得。

### 方案比较

| 方案 | 结论 |
| --- | --- |
| 保留 NSIS 小图 + Electron splash | 拒绝：仍是两个启动表面，且 NSIS 无法保证置顶 |
| 修改 electron-builder 的 `node_modules` 模板 | 拒绝：构建脆弱、升级易丢失、污染依赖目录 |
| 自写 portable 打包器 | 拒绝：范围过大，当前解压提速与 ZIP 直接展开已稳定 |
| 移除 NSIS `splashImage`，只保留 Electron splash，并提升置顶层级 | **采用**：一个初始化框； portable 解压阶段安静运行，Electron ready 后立即显示统一启动页 |

## 4. 预期行为

- 窗口根层不可滚动；长会话只在 `.conversation` 内滚动。
- 运行态新增内容、焦点变化和子像素舍入不会产生 document 滚动条。
- 对话区滚到顶部/底部时，滚轮不传递给外层。
- portable 启动只显示一个 Electron 初始化框；该框使用高优先级 always-on-top，显示时重新置顶并聚焦。
- 主窗口仍在初始化完成后才显示，splash 先于主窗口销毁。

## 5. 验证计划

- UX E2E 断言根容器与 `.app` 计算样式为 `overflow:hidden`，并注入临时高内容证明对话区仍可滚动、窗口 `scrollY` 保持 0。
- 桌面 smoke 输出 `splashAlwaysOnTop`，桌面验收断言为 `true`。
- 构建契约断言 portable 不再配置 `splashImage`，继续使用 `useZip:true`。
- 视觉基线确认正常状态无差异；桌面重建后运行 staging、生命周期、win-unpacked、portable 与启动时序验收。
