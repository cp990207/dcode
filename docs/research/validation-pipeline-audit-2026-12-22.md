# 验证与桌面构建流水线审计（2026-12-22）

## 结论

Phase 26 的验收时间并非主要花在 597 项单测或浏览器断言上，而是由三类成本叠加：

1. **多层验收重复执行同一输入的全量矩阵**：开发自测、A01–A12 专项验收、独立验收、发布验收各自重新运行部分昂贵命令。
2. **桌面构建每次全量重建 Server/CLI/官方插件运行时**：即使只是 UI/CSS 改动，也删除并重建运行时 dist。
3. **构建链内部存在确定冗余**：9 个官方插件 runtime 构建两轮、`stage/server` 拷贝两轮、staging tree hash 计算两轮、发布再复制约 1.08 GiB。

因此不能得出“验收没用”的结论。Phase 26 相对 `main` 有 85 个变更文件，完整矩阵有合理性；真正可优化的是**执行层级、复用条件和构建内部重复**。

### 本会话重复次数

当前会话的 job 记录直接显示了重复规模（包含修复后的重跑，并非全部都可避免）：

| 命令 | 会话内次数 |
| --- | ---: |
| UI 单测 | 6 |
| smoke（含 `.mjs` 与 `.sh`） | 12 |
| UX（含 `.mjs` 与 `.sh`） | 11 |
| 视觉更新 / 普通复跑 | 4 / 5 |
| Provider E2E | 3 |
| Resilience E2E | 6 |
| 全仓 typecheck | 3 |
| 桌面 full 回归 | 3 |
| 构建/打包相关调用 | 至少 3 套，另有本次优化后的 4 次对照构建 |

这说明“早早开发完但验收很久”不是错觉：同一会话中，昂贵 E2E 被多轮重复执行。独立验收者内部虽然没有重复成功命令，但开发自测与独立验收之间仍存在跨层重复。

## 可追溯耗时样本

以下来自当前仓库日志和文件时间戳，不是统一墙钟计时：

| 项目 | 样本 | 说明 |
| --- | ---: | --- |
| UI 单测 | 7.86s | 独立验收者报告的 Vitest duration；不是完整进程墙钟 |
| UX E2E | 44.79s | `08:22:39.482Z` → `08:23:24.275Z` |
| smoke E2E | 21.97s | `08:25:52.335Z` → `08:26:14.307Z` |
| 视觉 96 张 | 54.33s | 96 张 current PNG 的首末 mtime 跨度 |
| Provider E2E | 44.65s | `07:45:05.245Z` → `07:45:49.892Z` |
| 真实 Bash liveness | 29.03s | `08:23:45.191Z` → `08:24:14.219Z` |
| A08 专项 | 2.00s | `08:23:38.577Z` → `08:23:40.580Z` |
| 桌面产物窗口 | 约 5m40s | UI dist `16:10:44` → portable `16:16:24`；不代表完整构建命令耗时 |
| staging → portable | 191s | stage manifest `16:13:15` → portable `16:16:24`；可能包含人工间隔 |
| portable 单次解压 | 8.23s | 当前 `artifacts/desktop-startup/report.json` 的唯一样本 |

优化后首次 `dir` 构建新增了分阶段计时：UI 35s、Server/CLI/官方插件运行时 143s、桌面壳 1s、staging 10s、electron-builder dir 14s，总计 **203s**。第二次同输入构建命中运行时缓存：UI 32s、运行时复用 0s、桌面壳 1s、staging 8s、electron-builder dir 14s，总计 **55s**，耗时下降 **约 73%**。缓存命中后的 portable 构建总计 **142s**，其中 portable 压缩约 **95s**。

加入 ADR-011 插件/Agent staging 复用补丁后，冷 `dir` 构建实测：UI 38s、Server/CLI/插件运行时 **119s**、桌面壳 1s、staging 10s、electron-builder dir 15s，总计 **184s**。相比补丁前冷构建 203s 再降 **19s（约 9%）**；日志确认 9 个插件 runtime 只构建一轮，同平台 Agent staging 只执行一次。ZIP/NSIS/portable 压缩仍是主要不可消除成本。

Phase 26 没有保存完整构建日志、Gate 或独立验收 JSON，因此无法准确还原每条命令的总墙钟时间和执行次数。这本身就是需要修复的证据链问题。

## 重复验证矩阵

| 套件 | 主要独立价值 | 与其他套件的重叠 | 处理建议 |
| --- | --- | --- | --- |
| smoke | 真实 Mock 工具回合、审批、流式回复、会话刷新、性能 | 与 UX 在命令面板、设置、工具折叠、状态栏有重叠 | 保留核心闭环；开发中按改动跑，合并前一次 |
| UX | 工作区、模式、输入、浮层几何、响应式、逐帧动画 | 覆盖大量历史阶段，文件已 2278 行 | 暂不拆文件，先按 profile 选择；后续再拆场景组 |
| visual | 96 张确定性像素基线 | 与行为套件看同一界面，但验证维度不同 | 视觉改动必跑；`--update` 后只在合并前普通复跑一次 |
| Provider | 空 Provider 首启、Key、连接、编辑、落盘 | 与 UX 的模板加载/摘要重叠 | UX 只保留导航/表单可达，模板细节归 Provider |
| resilience | 杀 Server、重连、历史恢复、错误边界 | 与其他套件的连接检查有重叠 | 必须独立，不与有状态套件共享 Server |
| tool-liveness | 真实 OS Bash、计时、后台取消 | 与 UX 的静态工具夹具互补 | 工具/后台/取消改动必跑 |
| A08 | 无项目、非 Git、无模型诚实首启 | 与 UX 的 Phase 26 首页部分重叠 | 保留，成本仅约 2 秒 |
| 桌面七项 | 真实打包产物、portable、workspace 重启、元数据隔离 | startup 与 package 都验证启动链路 | 开发用 `--fast`，发布用 full |

### 实际重复发生在哪里

- A01–A12 验收者内部**没有重复执行成功命令**；UX、smoke、tool-liveness、resilience、A08 各一次，resilience 和 A08 的首次失败是命令/环境问题。
- 独立验收者内部只重复了 `git diff --check`；`test-desktop-package.mjs` 两次分别测 win-unpacked 和 portable，不是同一目标重复。
- 真正重复是**跨层重复**：lead 已跑过 UI 单测、UI build、visual、桌面 package、UX、smoke 等，独立验收又跑了其中一部分。
- Phase 23 曾因三轮审查修复多次全量复跑；Phase 24.1 分支验收后，最终 main 发布又重建并复跑。源码/包哈希变化时重跑必要，但同一输入上的单测、类型、Lint、视觉不应默认全部重跑。

## 桌面构建内部冗余

### 已确认

1. `build-desktop-agent-cli.mjs` 构建 9 个官方插件 runtime 后，`prepare-agent-node-bundle.mjs` 又构建同一批 9 个 runtime。
2. Agent bundle 先由 `stageDevAgentBundle()` staging，再由 `stageBundle()` 删除并重新 staging。
3. `extraResources` 先拷贝 `stage/server`，`afterPack` 再删除并完整拷贝一次；首轮至少浪费约 89 MiB 拷贝。
4. staging 生成 manifest 时计算一次 tree hash，`verifyStagedManifest()` 立即再算一次；测试阶段还会重算。
5. 发布复制 ZIP、NSIS、portable、win-unpacked 约 1.08 GiB，并再次读取约 1.31 GiB 计算哈希。
6. `test-desktop.sh` 完整模式启动 10 次打包产物；portable 启动 4 次，每次解压。

### 本次已消除

- Server/CLI/官方运行时增加**可审计哈希缓存**：完整文件树（仅排除 `.git`、`dist`、`node_modules` 等明确生成目录）、核心补丁、lockfile、Node/平台和关键产物全部匹配时才复用；`.md` Skill 与 `.sh` 构建资产同样使缓存失效。
- UI-only 构建不再触发 Server/CLI 全量重建；`DCODE_FORCE_RUNTIME_BUILD=1` 可强制重建。
- `DCODE_SKIP_PUBLISH=1` 可跳过根目录 `release/` 的约 1.08 GiB 复制，正式发布仍保持原行为。
- `stage/server` 改为只由 `afterPack` 拷贝一次。
- staging 构建阶段复用刚计算的 tree hash，避免立即重读整棵运行时树。
- 新增 `bash scripts/test-desktop.sh --fast`：只跑 staging、win-unpacked startup 和 package；发布前仍跑 full。
- 构建脚本增加 `[+Ns]` 分阶段计时和总耗时。

### 仍然存在但暂不动核心

- 官方插件 runtime 的两轮构建位于上游桌面脚本。彻底消除需要修改 ZCode 核心/上游脚本，应另立 ADR 和补丁，不在本次流程优化中绕过核心边界。
- ZIP/NSIS/portable 压缩是主要不可消除成本；当前已经用一次 electron-builder 调用共享 win-unpacked，便携版也已使用 ZIP 直接展开。
- portable 每次启动都要解压，单样本约 8.23 秒；full 模式重复解压 4 次。后续可让 portable 功能烟测复用首次解压目录，但需要独立改动测试装置。

## 验证分层与新入口

新增只读计划器：

```bash
# 查看当前分支合并前应跑什么
node scripts/verification-plan.mjs --profile merge --base main

# 发布前完整矩阵
node scripts/verification-plan.mjs --profile release --base main

# 桌面开发快速迭代
node scripts/verification-plan.mjs --profile desktop --base main

# 输出 JSON，供 CI/证据账本使用
node scripts/verification-plan.mjs --profile merge --base main --json
```

计划器只做选择，不执行命令，避免隐藏测试结果。其规则：

- `docs`：只跑 `git diff --check`。
- `quick`：UI 单测、类型、一次 UI 构建、smoke、UX；不跑视觉、Provider、韧性、桌面打包。
- `merge`：静态门控 + 核心边界 + 受影响 E2E；桌面改动使用一次 build 和 `test-desktop.sh --fast`。
- `desktop`：一次桌面构建 + full 桌面七项。
- `release`：完整矩阵一次；桌面构建同时生成 UI dist，不重复单独 build UI。

### 推荐执行纪律

| 阶段 | 应执行 | 不应默认执行 |
| --- | --- | --- |
| 开发中 | 受影响单测、类型检查、失败用例、针对性 E2E | 96 张视觉、Provider、韧性、桌面七项全量 |
| 合并前 | `merge` plan；UI 全量单测；一次构建；受影响 E2E；视觉/边界按改动 | 每个小修后重跑历史全套 |
| 发布前 | `release` plan；最终提交的一次干净构建；full 桌面；最终包哈希/版本/关键交互 | 同一提交上再次跑单测、类型、Lint、视觉 |
| 独立验收 | 审 diff、AC→测试映射、断言未削弱、证据哈希；亲跑 3–6 个高风险命令 | 默认重跑全部开发命令和 96 张视觉 |

## 本次验证结果

- 新增计划器、运行时缓存与桌面构建契约：**31/31 通过**。
- 桌面 fast：**41/41 工程测试 + staging + win-unpacked startup/package 通过**。
- 桌面 full：**七项全部通过**；win-unpacked 与 portable 均为 connected、plugins=11、skills=9、commands=1、mcp=6，workspace restart 与元数据隔离通过。
- 全仓 Lint：**0 error / 547 个既有 warning**；新增脚本单独 Lint **0 warning / 0 error**。
- 架构检查：**0 violation**；核心边界通过；`git diff --check` 通过。
- 同输入 `dir` 构建：**203s → 55s**；缓存命中后 portable：**142s**。
- 未删除或放宽任何既有 E2E 断言；full 桌面与 release 计划仍保留完整 portable 覆盖。
- 全新独立验收者亲跑 7 条标准并反证缓存/打包路径，返回 `passed=true`；证据包含 31/31 测试、语法检查、缓存命中、release plan 去重、打包烟测、核心边界与 afterPack 实际复制验证。

## 证据账本要求

每个阶段验收至少记录：

- `commit/tree hash`、工作区是否 dirty；
- 命令、退出码、开始/结束时间、output tail；
- 对应产物 SHA-256 或 tree hash；
- 测试 owner（开发/合并/发布/独立）；
- 复用来源（哪一次同输入证据）。

只有输入哈希未变化且产物哈希一致时才允许复用。独立验收可以复用开发证据，但必须明确标注“审证据”而非“亲跑”。Phase 26 当前缺少 Gate/独立 JSON，应在冻结提交后补一份可审计账本，而不是只保留状态文档中的 `passed=true`。

## 第二轮优化（2026-12-22）

在上一轮基础上继续处理四个剩余点：

1. **官方插件 runtime 双构建**：已通过 [ADR-011](../adr/ADR-011-official-plugin-runtime-build-reuse.md) + 版本化核心补丁落地。默认同平台非 Turbo 路径复用 CLI 已构建并验证的 9 个 runtime，并复用同平台 Agent staging；bootstrap、Turbo、跨平台和缺产物保持保守行为。
2. **portable 解压复用**：首次仍运行 portable stub 验证解压，后续功能烟测使用同一 SHA-256 对应的解压目录；哈希变化或目录损坏自动失效。
3. **UX 场景化**：已保留 `ux:full` 默认入口，同时支持 `redesign`、`workspace`、`composer-model`、`panels-statusbar`、`responsive-perf`；计划器按改动选择，legacy 流程哈希保护既有断言。
4. **验证执行器与账本**：新增可执行入口，顺序运行计划并记录提交/树哈希、命令、退出码、耗时、日志与证据；同输入可复用，release 关键命令默认 fresh。

### 第二轮验证结果

原始前后测量与命令输出已单独记录在 `artifacts/validation-pipeline-audit-2026-12-22.json`；四项实现的靶向测试、插件补丁哈希、核心边界、UX 单场景、执行器 fresh/reuse 与 portable 热缓存输出汇总在 `artifacts/validation-pipeline-audit-2026-12-22/targeted-evidence.log`。

- 集成契约测试：**80/80 通过**；定向 Oxlint **0 warning / 0 error**；全仓 Lint **0 error / 547 既有 warning**；架构 **0 violation**；核心边界自测 **10/10**、真实边界通过。
- ADR-011 冷 `dir` 构建：**203s → 184s**；Server/CLI/插件运行时 **143s → 119s**；日志确认 9 个插件只构建一轮、同平台 Agent staging 只执行一次。
- 新补丁后的缓存命中 portable 构建：**148s**；便携压缩仍为约 97s 的主要剩余成本。
- 桌面 full 七项通过；portable package 冷缓存 `miss/stub=true` 与热缓存 `hit/stub=false` 均通过，full portable 解压 **4 次 → 2 次**，单独热缓存 package 为 **0 次解压**。
- UX `--scenario all` 完整通过，`redesign` 与 `redesign,composer-model` 场景通过；主文件降至 798 行，legacy 断言哈希保持不变。
- `verify.mjs` 实际 fresh 执行与后续 reuse 均通过；证据报告见 `artifacts/verification/pipeline-integration.json`。环境缓存忽略 DSH/EFC 会话噪声，但会对 Node、PATH、DCODE/ZCODE 工具链变化失效。
- 全新独立验收者复跑 8 条标准并反证缓存/补丁/场景路径，返回 `passed=true`；未发现断言削弱、跳过测试或缓存绕过。
