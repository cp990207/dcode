# dcode 0.17.0 发布说明

- 发布日期：2026-12-17
- 产品阶段：`Phase 22 · MiniMax 套餐新模型适配`
- 代码分支：`phase/21-statusbar-token-rate` → `main`
- 版本 tag：`v0.17.0` / `phase-22-done`（annotated，均指向 `c97b561cdbcf1c0c3d3ceb53ba75c50026e357cd`）
- 源码提交：`dedc340`；合并提交：`c97b561`。

## 1. 本版范围

### Phase 21：状态栏实时 Token 速率

- UI-only 3 秒滑动窗口输出 TPS、TTFT、停顿与 density 估算。
- 官方 `turnHeader.outputTokens` 增量校准；空闲优先使用 `model.request.metrics` 精确请求指标。
- 明确区分浏览器接收估算与 Provider 精确结算，不把输入/缓存计入输出 TPS。

### Phase 21.1：阻塞交互与授权选择

- 修复 dcode 忽略 V4 `userInput` 导致 `ExitPlanMode` / `AskUserQuestion` 无入口。
- 新增计划审批、单选/多选问答、自定义反馈、上下题与跳过。
- 合并 `fullAccessOption`，贯通 `optionId/freeText/action/content` 应答。
- 阻塞交互出现时收起移动侧边栏和上下文浮层，390px 审批按钮不被遮挡。

### Phase 21.2：实时 Token 详情布局

- “请求模型”和“统计口径”改为通栏长文本行，标签单行、值使用完整内容宽度。
- 桌面与 390px 下长模型 ID 1 行、统计说明 2 行，无横向溢出。

### Phase 22：MiniMax 套餐新模型目录

- MiniMax M Plan 可补齐 `DeepSeek-Flash`（1M 上下文 / 384K 输出 / low·medium·high·xhigh·max）。
- 按量模板另有 `MiniMax-M4-Highspeed`。
- 创建 Provider 时默认勾选补齐，编辑器支持逐个/全部添加；上游收录后条目自动消失。
- 通过核心既有 `addPersonalModel` 写入个人 Provider 配置，不修改核心、内置配置、V4 或 Server API。

## 2. 工程与测试装置

- 修复 Windows 进程树终止后立即删除临时目录的 `EPERM` 竞态。
- staging、打包 smoke 与 UX 版本断言读取构建工作副本，兼容预览版本与源码版本隔离。
- E2E 剔除继承的 `ZCODE_SERVER_AUTH_TOKEN`，Edge 单实例转发时使用独立 profile。

## 3. 验收结果

- UI 67 文件 / 489 单测、类型检查、Lint 0 error、生产构建、smoke 500 轮 60fps、Provider E2E、UX E2E、视觉 80 张与核心边界（19,356 文件，0 missing / 0 unexpected）全部通过。
- 桌面七项回归 **7/7**；win-unpacked `total=1630ms`、portable `extraction=10097ms total=3989ms`，均 `connected=true`、`workspace-restart=persisted`。
- 打包成品再次完成完全访问 + Plan → ExitPlanMode → 批准 → 继续闭环；桌面/390px 审批按钮均 `hit=true`，实时 Token 浮层“请求模型”1 行、“统计口径”2 行，无横向溢出。
- 源码验收证据：`artifacts/release-0.17.0/source-verification.json`；桌面日志：`artifacts/release-0.17.0/desktop-regression.log`；成品证据：`artifacts/release-0.17.0/packaged-interaction-verification.json`。
- 独立验收：全新验证者复跑 tag/提交、包元数据、489 单测、类型检查、Lint、UX、产物哈希、ZIP 完整性、桌面七项日志、打包成品交互/浮层与旧版备份，12 项验收命令全部通过，`passed=true`；证据 `artifacts/release-0.17.0/independent-verification.json`。验收时仅剩发布证据文档未提交，其中 `AGENTS.md` 为 Phase 22 发布状态更新，随后纳入发布证据提交。

## 4. 产物

- 根目录 `release/`：win-unpacked、ZIP、NSIS、portable、README 与 `manifest.json`。
- 旧 `0.16.0` 产物备份：`artifacts/release-0.17.0/preflight-0.16.0/`（gitignored）。
- 便携包：211,348,029 bytes；SHA-256 `04554261f63a4b0862f3998fcd78cfe448083e1df8da4f87ee41968de2a8b12e`。
- NSIS：163,090,304 bytes；SHA-256 `0438d253944eb275c6745f59a05da7a7fa06854c7db335fb63b54ec4257c763a`。
- ZIP：207,150,470 bytes；SHA-256 `46ebb69aefd2a80a476cf207f302b762f10f704f22ec2cb1d255b8fa56734af3`；5,673 entries。

## 5. 已知限制

- `DeepSeek-Flash` 的模型 ID 来自 MiniMax 官方 API 枚举，未经真实 Key 推理验证；以 UI 连接测试为准。
- 套餐目录当前只覆盖 MiniMax 两个模板。
- 仅 Windows x64 桌面产物验证；未代码签名，无自动更新。
- ZCode 核心、V4 schema、Server API、桌面壳与 `references/` 零修改。
