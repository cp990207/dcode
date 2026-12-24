# dcode UI 第二阶段精细化调研

> 日期：2026-12-23

## 参考与现状

- 原始参考：`artifacts/phase26-ui-redesign/assets/reference-home.png`。
- 修改前运行截图：`artifacts/phase26-home-fix/ux-final/redesign-home-1600.png`。
- 当前 shell 已具备三栏、920px 首页列和中性首页焦点；本阶段不再改变整体布局，只调整比例、层级与状态。

## 源码审计结论

1. **字体**：根 `--text-base:14px`，但模式栏 11px、状态栏 10.5–11px、上下文行 12px、Composer 正文 15px，多个后置样式层继续覆盖，导致控件与容器比例失衡。
2. **主题**：`styles-redesign.css` 已定义深色变量，但缺少用户规定的完整语义 token；`styles-modern.css` 仍残留渐变、阴影和 translate 上浮，与“克制、平面、150ms”目标不完全一致。
3. **侧栏**：搜索和归档位于当前工作区内部；工作区操作按钮在当前行常显；`sidebar-footer` 虽隐藏但 DOM 仍重复插件/设置入口；侧栏宽度固定，无拖动。
4. **空白会话**：`App.tsx` 为尚未进入 sessions-index 的当前会话合成“新会话”行，且每次渲染写入 `Date.now()`，是空白会话列表跳动/重复的首要来源。
5. **输入框**：正文/占位均继承 15px；发送按钮已有 42px 尺寸但禁用态弱、图标仅 15px；模型/权限触发器仍为 12.5px。
6. **标题栏**：`subtitle` 重复显示工作区、模型和连接状态，与输入框及状态栏信息重复。
7. **状态栏**：高度 32px、文字 10.5px、连接点 6px；真实统计组件应保留，但首页空态需要更清晰的“本地已连接 + 上下文”层级。
8. **DPI**：Desktop 未设置 `zoomFactor`，由 Electron/Chromium 处理系统缩放；需要同时验证 CSS 逻辑尺寸与 `devicePixelRatio`，不能只看物理截图。

## 设计决策

- 新增完整语义 token，并让旧变量映射到新变量，避免大范围替换组件契约。
- 字体栈首选 Inter，回退 Segoe UI Variable / Segoe UI / Microsoft YaHei UI；根字号固定 16px，body 14px，组件按规范显式设置。
- 图标继续使用项目内 SVG 线性库，统一 1.75px 描边；补齐 CodeXml、Layers、GitPullRequest、Bug 和明确齿轮图标。
- 侧栏宽度独立持久化，拖动与键盘调整共用 clamp 函数。
- 无真实用户名时展示中性用户图标，不编造身份；Electron 通过 `getInfo()` 提供本机用户名首字母。
- 未实现的终端入口明确禁用并说明原因，不以假按钮掩盖能力边界。

## 验证策略

- 在 UX harness 增加独立 `refinement` 场景，读取 computedStyle 和 bounding rect，而不是只检查 CSS 文本。
- 浏览器矩阵使用 `deviceScaleFactor=1/1.25/1.5`；桌面矩阵使用 Electron 命令行强制缩放，验证实际 WebContents。
- 所有截图保存到 `artifacts/phase26-ui-refinement/`，JSON 记录 viewport、DPR、字体、几何、溢出和焦点状态。

## 实施后复核

- computedStyle 确认深色主区域/侧栏/模式栏实际色值为 `#0c0d12/#13151c/#101117`，正文 `#f2f3f8`，不是仅 token 声明正确。
- 搜索框曾继承旧 `.session-search-wrap { flex:1 }`，实测被拉高到 377.5px；最终层显式 `flex:none` 后固定 40px。
- 侧栏拖动分隔器初始命中区跨在网格边界，实测拖动无效；扩大并内移命中区后 240/380px 边界、键盘步进与刷新持久化通过。
- 当前会话时间被旧 active 规则隐藏；最终层恢复静止显示、悬停隐藏，操作按钮仍只在 hover/focus 显示。
- 发送按钮禁用→启用存在 150ms 过渡，验收需等待过渡终态再读取颜色，避免把中间 `oklab` 值误判为回归。

## 首页密度收敛复核（2026-12-23）

- 用户反馈：首页字体偏大、留白偏多，整体接近低分辨率宣传页，缺少桌面工具的精细与紧凑感。
- 度量确认：原首页内容列 820px 目标前的实际规范为 920px，标题 36px、Logo 84px、Composer 196px、快速开始卡 56px，标题到 Composer、Composer 到上下文、上下文到快速开始分别为 40/12/56px。
- 处理：内容列收敛为 820px；标题 30px、Logo 64px、Composer 176px、正文/占位 15/14px、工具栏与发送按钮 38px、快速开始卡 50px；区块间距改为 28/8/32px，上下文 13px、快速开始标题与卡片 14px。
- 边界：只收敛 Code 首页，会话输入框继续保留 17/16px 与 42px 工具栏，避免把首页密度调整扩散到长会话编辑区。
- 证据：`artifacts/phase26-home-density/home-density-before-after.png`、`artifacts/phase26-home-density/ux/ui-refinement-matrix.json`、`artifacts/phase26-home-density/desktop/dpi/desktop-ui-refinement.json`。

## Phase 26.3 紧凑密度审计（2026-12-23）

- 用户反馈整体仍像放大的桌面软件。复测确认旧规范为 80px 模式栏、304px 侧栏、52/34px 顶底栏、30px 标题、64px Logo、176px Composer、38px 发送按钮和 50px 快捷卡。
- 缩放链路没有重复实现：项目无 `rem`，最终层无全局 `zoom/scale`；Electron 仅在用户主动执行缩放命令时调用 `setZoomLevel`，启动未设置 `zoomFactor`。保留这些命令可避免删除既有功能。
- 多层 CSS 覆盖是主要风险。旧 `.new-session { height:34px }` 会压过仅设置 `min-height` 的新规则；旧状态 pill/meter 固定 24px 也会破坏 24px 底栏。最终层显式设置高度后 computedStyle 与几何断言一致。
- Composer 自适应曾因全局 `flex:1` 让会话输入框被容器最小高度锁住。仅首页 textarea 保留 flex 填充，会话输入框继续由既有 `useLayoutEffect` 控制 44–280px 自适应。
- 新体系采用 13px 根字号、14px 正文、11/12px 辅助信息、60/240/42/24px 外壳、780px 首页列与 120px 首页 Composer；暗色变量与用户给定值对齐。
- 浏览器矩阵覆盖 2560×1440、1920×1080、1600×1000、1440×900、1366×768、1280×800 与三档 DPR。Electron 固定 1366×768 复跑三档 DPI；2560 桌面窗口受当前显示器工作区限制，不能作为 UI 回归失败。
- 完整 UX 中失效引用场景出现过一次异步断言竞态；改为等待“引用文件不存在”错误与草稿保留同时成立，不改变产品逻辑，最终 full UX 通过。
- 独立验收反证要求进一步收紧 Composer 测试：气泡色差上限恢复为 10，长输入增加到 20 行并精确断言 280px 封顶；产品代码不变，严格场景与 legacy 哈希均通过。
