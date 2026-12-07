# 桌面启动界面“双框”根因与单一表面修复调研

- 日期：2026-12-07
- 范围：Electron splash 原生窗口、`startup.html` 页面层级、桌面 smoke 与构建契约
- 约束：ZCode Agent 核心、协议与 `references/` 只读；产品版本保持 `0.13.0`

## 1. 用户反馈

Phase 16 移除 portable NSIS 解压图并提升 Electron splash 置顶层级后，用户仍觉得初始化界面“像有两个框”。本轮先区分“两个窗口/两个启动表面”与“一个窗口里的两层视觉表面”，避免继续错误地删启动阶段。

## 2. 证据

### 2.1 窗口与页面配置

- `createSplashWindow()` 只创建一个 `560×430`、`frame:false` 的 `BrowserWindow`，没有创建第二个 splash 窗口。
- 该窗口使用不透明 `backgroundColor: backgroundForTheme(appTheme)`：暗色为 `#141517`，亮色为 `#f6f5f2`。
- `startup.html` 的 `body` 又使用不透明 `background: var(--bg)`，居中放置 `520px` 宽、`border-radius:18px` 的 `.card`；卡片背景为 `--surface`，暗色为 `#1c1f20`。
- 因此原生窗口矩形、页面底色边距和内部卡片是三个嵌套几何层；用户看到的外框是原生窗口/页面底色，内框才是真正的初始化卡片。

### 2.2 用户截图像素几何

对用户截图 `artifacts/phase17-user-startup-double-frame.png` 做像素采样：

- 外层深色矩形横向约为 `x=166..1283`，宽约 `1118px`。
- 卡片表面横向约为 `x=207..1242`，宽约 `1036px`。
- 两侧各约 `41px` 的深色边距，正好对应 `560−520=40 CSS px` 在约 200% 显示缩放下的物理像素。
- 卡片表面颜色为 `#1c1f20`，外层页面底色为 `#141517`；两层颜色接近但不同，再加窗口/卡片阴影，形成“双框”观感。

这证明剩余问题不是 NSIS 与 Electron 再次同时出现，而是**同一个 Electron 窗口内保留了不透明外框**。

## 3. 方案比较

| 方案 | 结论 |
| --- | --- |
| 继续删除启动阶段或 NSIS 配置 | 拒绝：NSIS splash 已移除，且当前没有第二个启动窗口 |
| 把窗口底色改成卡片色，让两层颜色一致 | 拒绝：仍会看到原生矩形与卡片圆角/阴影组成的双层轮廓 |
| 去掉内部 `.card`，让 body 充当卡片 | 拒绝：窗口尺寸、圆角、阴影与内容布局耦合，后续调整易回归 |
| 原生窗口透明 + HTML 根/body 透明，只保留 `.card` 一个不透明表面 | **采用**：从合成层消除外框，卡片圆角与单层阴影直接叠在桌面上 |
| 同时缩小窗口到卡片精确尺寸 | 拒绝：没有为阴影和未来内容增长留出空间，且不能单独解决圆角外底色 |

## 4. 修复设计

- `BrowserWindow` 增加 `transparent:true`，`backgroundColor:"#00000000"`。
- `startup.html` 明确 `html, body { background:transparent; }`，删除不再使用的 `--bg` token。
- `.card` 保持唯一不透明表面，保留现有边框、圆角和一层阴影。
- always-on-top、`moveTop()`、`focus()` 与现有生命周期不变。
- smoke 记录 splash 页面根/body/卡片计算样式，打包烟测断言外框透明、卡片不透明。
- 构建契约静态断言 `transparent:true` 与零alpha背景；Electron 的 `getBackgroundColor()` 不返回 alpha，不能作为运行时透明证明。
- 用真实 Electron 窗口在桌面上截图，确认透明边距显示桌面背景而非黑/白矩形；证据为 `artifacts/phase17-splash-before-after.png`，暗/亮主题分别为 `artifacts/phase17-splash-fixed-dark.png` 与 `artifacts/phase17-splash-fixed-light.png`。

## 5. 验收标准

1. 用户截图中的外层 `#141517` 矩形消失，只看到一张初始化卡片。
2. 亮色/暗色主题下卡片内容、圆角、阴影和置顶行为保持正常。
3. portable 仍只有一个 Electron splash，解压安静期与启动时序不回退。
4. 桌面 smoke 的 `splashAlwaysOnTop=true`，页面根/body 透明、卡片不透明；构造契约断言原生窗口透明，真实截图无外层矩形。
5. UI 单测、桌面契约、smoke、视觉、桌面回归与独立验收通过；核心零修改。
