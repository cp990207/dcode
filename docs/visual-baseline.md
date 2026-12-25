# 视觉基线（Phase 3 → Phase 27）

> 基线清单：[visual-baseline.json](visual-baseline.json)（入库）
> 截图产物：`artifacts/visual/baseline/`、`artifacts/visual/current/`（gitignored）
> 工具：`scripts/e2e-visual.mjs`（Playwright + 隔离 dcode Server + pngjs）

## 1. 目的

用可重复的截图对比，及时发现“样式/结构调整”造成的视觉回归。基线只覆盖**确定性夹具**，不包含真实会话/动态时间/环境相关状态。

## 2. 覆盖范围

| 目标 | URL/夹具 | 截图元素 | 主题 | 视口 |
| --- | --- | --- | --- | --- |
| 现代应用外壳 | `/` + 等待会话就绪 | `.app` | light/dark | 1280×800、768×900 |
| 输入区聚焦 | `/` + 聚焦 composer | `.composer` | light/dark | 1280×800、768×900 |
| 对话 | `/?visual=1` | `.conversation` | light/dark | 1280×800、768×900 |
| 工具过程 | `/?visual=tools` | `.conversation` | light/dark | 1280×800、768×900 |
| 工具长时间运行 | `/?visual=tool-liveness` + 展开首个工具 | `.conversation` | light/dark | 1280×800、768×900 |
| 工具后台任务 | `/?visual=tool-background` + 展开工具/后台输出 | `.conversation` | light/dark | 1280×800、768×900 |
| 工具错误态 | `/?visual=tool-error` + 展开工具组 | `.conversation` | light/dark | 1280×800、768×900 |
| 思考过程 | `/?visual=reasoning` + 展开思考 | `.conversation` | light/dark | 1280×800、768×900 |
| 计划 + 上下文浮层预览 | `/?panels=1` | `.main` | light/dark | 1280×800、768×900 |
| Diff 统一 | `/?diff=1` | `.diff` | light/dark | 1280×800、768×900 |
| Diff 并排 | `/?diff=1` + 点击“并排” | `.diff` | light/dark | 1280×800、768×900 |
| 大 diff 保护 | `/?diff=large` | `.diff` | light/dark | 1280×800、768×900 |
| 命令面板 | `/` + `Ctrl+K` | `.command-palette` | light/dark | 1280×800、768×900 |
| 上下文浮层 | `/?popover=context` | `.context-popover` | light/dark | 1280×800、768×900 |
| 模型菜单 | `/?popover=model` | `.model-popover` | light/dark | 1280×800、768×900 |
| 斜杠命令面板 | `/` + 输入 `/` | `.composer-command-menu` | light/dark | 1280×800、768×900 |
| 模式菜单 | `/?popover=mode` | `.mode-menu` | light/dark | 1280×800、768×900 |
| 子 Agent 面板 | `/?popover=subagents` | `.session-insights-popover` | light/dark | 1280×800、768×900 |
| 上下文时间线 | `/?visual=timeline` | `.context-timeline-view` | light/dark | 1280×800、768×900 |
| 任务摘要 | `/?visual=tasks` | `.task-dock` | light/dark | 1280×800、768×900 |
| 计划（收起） | `/?panels=1` | `.plan-panel` | light/dark | 1280×800、768×900 |
| 计划（展开） | `/?panels=1&expanded=1` | `.plan-panel` | light/dark | 1280×800、768×900 |
| 状态栏读数 | `/?visual=statusbar` | `.statusbar` | light/dark | 1280×800、768×900 |
| 状态栏运行态 | `/?visual=statusbar-running` | `.statusbar` | light/dark | 1280×800、768×900 |
| 对话首页 | `/?chatVisual=home` | `.chat-home` | light/dark | 1280×800、768×900 |
| 对话线程 | `/?chatVisual=thread` | `.chat-thread` | light/dark | 1280×800、768×900 |
| 对话来源抽屉 | `/?chatVisual=thread` + 打开来源 | `.chat-source-drawer` | light/dark | 1280×800、768×900 |

共 108 张（27 个目标 × 2 主题 × 2 视口）。Phase 8 新增模式菜单、计划收起/展开、状态栏读数；Phase 10 新增斜杠命令面板；Phase 14 新增工具过程与错误态；Phase 15 新增思考过程；Phase 18 将对话内容列扩大到 `1440px`；Phase 19 将状态栏拆为独立 idle/running 夹具；Phase 20 补齐子 Agent、上下文时间线与任务摘要；Phase 23 新增工具长时间运行与后台任务；Phase 24 新增现代应用外壳与输入区聚焦，并更新全部视觉令牌；Phase 27 新增对话首页、对话线程与来源抽屉。夹具内容固定，不含时间戳、随机数据或真实模型输出。

## 3. 命令

```bash
# 首次或有意修改视觉后更新基线
bash scripts/e2e-visual.sh --update

# 日常/提交前对比（差异时退出码非 0）
bash scripts/e2e-visual.sh
```

脚本会：
1. 启动隔离 Server（18031）与临时数据目录；
2. 依次打开夹具，设置 viewport/theme，等待字体与布局稳定；
3. 关闭动画/过渡/caret；
4. 截取目标元素并写入 `artifacts/visual/{baseline|current}/`；
5. 用 `pngjs` 解码 RGBA，逐像素比较，允许 ±2 通道差与 ≤0.1% 超差像素；同时把像素 SHA-256 写入 manifest 供追溯。

## 4. 稳定性约定

- 夹具数据固定：`src/app/visualFixture.ts`、`panelsFixture.ts`、`diffFixture.ts`；
- 不截图动态会话、流式输出、真实 Provider/MCP 状态；
- 截图前注入 `animation:none; transition:none; caret-color:transparent`；
- 浮层位置取整，避免亚像素抖动；
- 圆角/阴影/半透明表面的 1–2/255 通道差视为 AA 等价，不因此重建基线；
- 连续两次运行已验证通过；跨机器/字体环境仍需重新生成。

## 5. 更新策略

- 有意的视觉变更：运行 `--update`，人工查看 `artifacts/visual/baseline/` 中变更图，确认后提交 `docs/visual-baseline.json` 与代码；
- 意外差异：先看 `artifacts/visual/current/` 对应图；日志中的 `CHANGED` 给出超差像素数/最大通道差/比例；
- 跨机器/OS/浏览器：像素哈希会因字体渲染差异失效，需在目标环境重新生成基线并在 PR/提交说明中注明；
- 比较实现：`pngjs` 解码 + 逐像素 RGBA 差值；不再直接比较 PNG 字节哈希（编码器压缩差异会造成假阳性）。

## 6. 与 E2E 冒烟的分工

- `scripts/e2e-smoke.sh`：功能/交互/性能，含真实 Write 审批、工具组、Diff 切换、命令面板、布局恢复；
- `scripts/e2e-visual.sh`：确定性的视觉外观回归，不替代功能验证。
