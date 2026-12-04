# Phase 4：日常使用与稳定 — 执行计划

> 状态：**🟡 工程完成（P4-0–P4-5），dogfooding 进行中（2026-12-03 → 2026-12-17）**
> 分支：`phase/4-stability`（已整合进 `main`，tag `phase-4-rc`）；每个增量独立提交，关键节点打 tag（`p4-start`、`p4-foundation`、`p4-observability`、`p4-data-tools`、`p4-resilience`、`p4-upgrade-rehearsal`、`p4-feature-complete`、`phase-4-done`）。
> 目标：把 dcode 从“功能完整”推进到“每天敢用、坏了能恢复、上游能升级、数据能备份”。
> Gate G4：连续两周日常使用无阻断；升级演练通过；备份/恢复演练通过；运行手册可照做；ZCode Agent 核心零修改。

## 0. 起点审计（2026-12-03）

### 0.1 已完成（P0–P3）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 单会话闭环（连接/流式/工具/审批/diff/刷新恢复） | ✅ | `docs/status-report.md`；`artifacts/real-model/` |
| 能力暴露（会话/模型/Provider/上下文/MCP/Skills/Commands/回滚/子 Agent） | ✅ | `plans/phase-2-capabilities.md` |
| UI/UX（Markdown/代码块/高亮/轮次/工具卡/长会话/diff/审批/面板/命令面板/布局） | ✅ | `plans/phase-3-polish.md` |
| 自动化回归（165 单测 + 跨进程冒烟 + 24 张视觉基线） | ✅ | `bash scripts/e2e-smoke.sh`、`bash scripts/e2e-visual.sh` |
| 核心零修改 | ✅ | `bash scripts/verify-references.sh` |
| 单进程托管 / 启动脚本 / 运行手册 | ✅ 基础版 | `scripts/start-dcode.sh`、`docs/runbook.md` |

### 0.2 P4 要解决的差距

| 差距 | 影响 | 对应任务 |
| --- | --- | --- |
| 无运行版本清单（UI 构建、核心 commit、协议版本不可见） | 升级/排障时无法确认“现在跑的是什么” | P4-0.2 |
| 只校验 `references/`，未校验工作副本核心是否被改 | “核心零修改”缺少工作副本证据 | P4-0.3 |
| 无 dogfooding 记录机制 | 两周使用问题不可追溯、不可复盘 | P4-0.4 / P4-6.x |
| 启动无体检、无 PID/状态、无日志落盘/轮转 | 启动失败只能靠猜；崩溃后无日志 | P4-1.1–P4-1.5 |
| 无备份/恢复工具；SQLite 在运行中复制可能不一致 | 数据丢失不可恢复；升级前无法保底 | P4-2.1–P4-2.4 |
| 断线不自动重连；连接错误要手工刷新 | 日常使用中一次网络抖动就中断 | P4-3.2–P4-3.3 |
| 前端异常可能白屏；无诊断导出 | 出问题无法自救/反馈 | P4-3.1 / P4-3.4 |
| 升级流程只有文档，未演练 | 上游更新时不知道会坏在哪 | P4-4.1–P4-4.4 |
| 运行手册未覆盖日常运维 | 每次都要翻聊天记录/经验日志 | P4-5.1 |
| 两周 dogfooding 未开始 | Gate G4 的时间条件未满足 | P4-6.1–P4-6.3 |

## 1. 执行原则与完成定义

1. **一步一验证**：每项必须有可重复执行的验证命令或明确的手工验收路径，没有证据不算完成。
2. **一步一提交**：代码、文档、证据索引分开提交；每个增量至少一个 `feat/fix/test/docs/chore` 提交。
3. **可追溯**：每项完成后更新本文件“进度记录”、`progress/status.md`、`docs/status-report.md`；踩坑写 `experience/log.md`；证据写入 `artifacts/`（gitignored）并在文档中给出路径。
4. **可回滚**：脚本类改动保留旧行为开关（如 `--no-log` / `--foreground`）；数据类操作必须先备份、后执行。
5. **核心只读**：任何对 `.work/zcode` 核心源码的改动都不允许；只允许在 `apps/dcode-ui` 与构建产物中工作。
6. **不伪造**：无法验证的项标注“未验证/阻塞”，不把“代码写完了”当成“通过”。

每项完成的 DoD：

- [ ] 代码/脚本/文档已提交；
- [ ] 有单元测试、脚本自测或 e2e 断言；
- [ ] 有一条手工验收命令/路径；
- [ ] `progress/status.md` 与本计划同步；
- [ ] 证据路径可定位；
- [ ] 未修改 ZCode 核心（P4-0.3 脚本通过）。

## 2. 工作项总表

状态图例：⬜ 未开始 / 🟡 进行中 / ✅ 完成。依赖列中的编号必须先完成。

| 编号 | 范围 | 验收标准 | 验证方式 | 依赖 | 预估 |
| --- | --- | --- | --- | --- | --- |
| P4-0.1 | 基线复核 + Phase 4 计划 | 单测/构建/冒烟/视觉/参考校验全绿；计划落库；分支与 tag 建立 | 命令输出 + git log/tag | — | 小 |
| P4-0.2 | 运行版本清单 | 构建生成 `version.json`；设置页“关于”显示 UI 版本/构建 commit/核心版本/协议；缺失时降级不报错 | 单测 + curl + Playwright 断言 | P4-0.1 | 小中 |
| P4-0.3 | 核心边界校验 | `.work/zcode` 核心源文件与参考快照逐文件哈希一致；排除 `apps/dcode-ui` 与构建产物；失败可定位文件 | 脚本自测（pass/篡改/fail）+ 实跑 | P4-0.1 | 中 |
| P4-0.4 | dogfooding 记录机制 | 建立严重度分级、模板、每日记录表；种入当前已知问题；开始日期明确 | 文档评审 + `progress/status.md` 链接 | P4-0.1 | 小 |
| P4-1.1 | 环境体检 `doctor` | 检查 Node/pnpm/工具链/工作副本/构建产物/runtime host/数据目录/端口；PASS/WARN/FAIL 清晰；支持 `--json` | 实跑 + JSON 解析 + 负例（缺文件） | P4-0.3 | 中 |
| P4-1.2 | 运行健康检查 `healthcheck` | 检查 `/api/server-info`、`/`、`/version.json`；校验版本/协议/workspace；未运行时有明确提示 | 启动/停止两次实跑 | P4-0.2 | 小中 |
| P4-1.3 | 启动加固：端口与运行清单 | 启动前检查端口占用；写 `run/dcode.json`（pid/port/workspace/data/version/startedAt）；退出清理 | 隔离端口启动/停止 + 清单校验 | P4-1.1 | 中 |
| P4-1.4 | 日志落盘与轮转 | 服务端输出落 `workbench/.work/logs/`；启动时按大小轮转；`--no-log` 保留前台输出 | 启动后日志存在 + 轮转测试 | P4-1.3 | 中 |
| P4-1.5 | `status` / `stop` 命令 | 读取运行清单与健康检查；`stop` 优雅终止并清理；重复执行安全 | 生命周期脚本测试 | P4-1.2/1.3 | 中 |
| P4-2.1 | 数据备份 | 备份 `zcode-data` 为 tar.gz + manifest（版本/commit/文件数/SHA-256/大小）；默认保留最近 N 份；运行时拒绝或显式 `--force` | 自测脚本 + 真实数据备份 | P4-1.5 | 中 |
| P4-2.2 | 数据恢复 | 校验 manifest/哈希；恢复前自动安全备份；要求显式确认；恢复后校验文件一致 | 自测脚本 + 实跑 | P4-2.1 | 中 |
| P4-2.3 | 数据工具自测 | 备份→篡改→恢复往返一致；损坏包被拒绝；运行中拒绝；退出码正确 | `bash scripts/test-data-tools.sh` | P4-2.2 | 中 |
| P4-2.4 | 数据运维文档 | 运行手册包含备份/恢复/保留策略/风险；照做可完成一次备份恢复 | 手工照做 + 文档评审 | P4-2.3 | 小 |
| P4-3.1 | 全局错误边界 | React 异常不白屏；显示错误摘要/复制诊断/重新加载；`?crash=1` 夹具可复现 | 单测 + e2e 夹具 | P4-0.2 | 中 |
| P4-3.2 | 重连策略与状态 | 指数退避 + 上限 + 可取消；状态栏显示“重连中 N”；纯函数可测 | 单测 + UI 断言 | P4-3.1 | 中 |
| P4-3.3 | 断线自动重连与会话恢复 | Server 重启后客户端自动重连、重新订阅、恢复上次会话与历史 | e2e 杀进程/重启 + 断言 | P4-3.2 | 大 |
| P4-3.4 | 诊断信息导出 | 环形缓冲记录连接/错误事件；设置页可复制/下载诊断 JSON；不含 Key | 单测 + e2e | P4-3.1 | 中 |
| P4-4.1 | 升级手册 | 升级前检查、备份、更新参考、重建工作副本、回归、回滚、证据模板完整 | 文档评审 + 命令可照做 | P4-2.4/P4-1.x | 小中 |
| P4-4.2 | 无网络升级流水线演练 | 从当前锁定参考重建一份干净工作副本，安装/构建/跑单测/冒烟，产出证据包 | `bash scripts/rehearse-upgrade.sh` | P4-4.1 | 大 |
| P4-4.3 | 实网升级演练 | 更新参考到最新、记录 LOCK 变化、跑演练；失败可回滚到旧工作副本 | 实网升级 + 回归证据 | P4-4.2 + 用户确认窗口 | 大 |
| P4-4.4 | 升级差异与边界复核 | 升级前后核心文件清单/提交差异可读；边界校验通过 | 差异报告 + P4-0.3 | P4-4.3 | 中 |
| P4-5.1 | 日常运行手册/FAQ | 覆盖 doctor/status/logs/backup/restore/upgrade/常见故障；README 入口更新 | 手工照做 + 文档评审 | P4-1.x/P4-2.x/P4-4.x | 中 |
| P4-5.2 | Windows 一键启动（可选） | `.cmd` 入口调用 Git Bash 脚本；桌面快捷方式说明 | 实跑 `.cmd` | P4-1.5 | 小 |
| P4-6.1 | 两周 dogfooding 启动 | 2026-12-03 起每日记录；问题有 ID/严重度/复现/处理 | `progress/dogfooding.md` | P4-0.4 | 时间门控 |
| P4-6.2 | dogfooding 问题修复 | 每个 P0/P1 问题有修复提交、测试/证据、日志闭环 | issue 记录 + commit + 回归 | P4-6.1 | 持续 |
| P4-6.3 | G4 复盘与收口 | 两周无阻断；全量回归；文档/tag/验收 tag | Gate 清单 | P4-6.2（≥2026-12-17） | 小 |

### 2.1 进度记录

| 增量 | 状态 | 证据 | 备注 |
| --- | --- | --- | --- |
| P4-0.1 基线复核 + 计划 | ✅ 2026-12-03 | `artifacts/phase4/baseline-2026-12-03.txt`；tag `p4-start` | 165 单测 / 构建 / 冒烟 PASS（171ms·19,919 节点·60fps）/ 视觉 24 张零差异 / 参考校验通过 |
| P4-0.2 运行版本清单 | ✅ 2026-12-03 | `artifacts/phase4/p4-0-2-version.txt`；`artifacts/e2e/settings-about.png` | 178 单测；e2e 断言 UI 版本/构建 commit；`version.json` 含核心 commit 与 Node 版本 |
| P4-0.3 核心边界校验 | ✅ 2026-12-03 | `artifacts/phase4/p4-0-3-core-boundary.txt`；`docs/core-boundary.md` | 17,522 个参考文件逐个校验；仅 `pnpm-workspace.yaml` + `pnpm-lock.yaml` 两处允许差异；自测 5 个用例通过 |
| P4-0.4 dogfooding 记录 | ✅ 2026-12-03 | `progress/dogfooding.md` | 起止 2026-12-03 → 2026-12-17；种入 DF-001…DF-010 |
| P4-1.1 doctor | ✅ 2026-12-03 | `artifacts/phase4/p4-1-1-doctor.txt` | 18 项检查；`--json`/`--deep`；自测 2 用例；负例 exit 1 |
| P4-1.2 healthcheck | ✅ 2026-12-03 | `artifacts/phase4/p4-1-2-healthcheck.txt`、`p4-1-2-healthcheck.json` | 未启动 FAIL / 启动 PASS / workspace 匹配 / 停止 FAIL；4 项检查 |
| P4-1.3 启动加固 | ✅ 2026-12-03 | `artifacts/phase4/p4-1-3-startup.txt`、`p4-1-3-manifest.json` | 端口预检；运行清单记录 Windows 监听 PID；退出只清理自己的清单；重复启动幂等 |
| P4-1.4 日志轮转 | ✅ 2026-12-03 | `artifacts/phase4/p4-1-3-startup.txt` | `logs/dcode.log`；>10MB 轮转 `.1/.2/.3`；`--no-log` 不落盘 |
| P4-1.5 status/stop | ✅ 2026-12-03 | `artifacts/phase4/p4-1-3-startup.txt` | status 显示清单+健康；stop 按 PID/端口停止并释放；重复 stop 安全 |
| P4-2.1 备份 | ✅ 2026-12-03 | `artifacts/phase4/p4-2-data-tools.txt` | tar.gz + manifest（逐文件 SHA-256）；运行中拒绝/`--force`；prune 10；真实数据备份 PASS |
| P4-2.2 恢复 | ✅ 2026-12-03 | `artifacts/phase4/p4-2-data-tools.txt` | 校验归档/manifest/逐文件哈希/路径安全；pre-restore 备份；旧目录保留 |
| P4-2.3 数据工具自测 | ✅ 2026-12-03 | `artifacts/phase4/p4-2-data-tools.txt` | 5 组用例：往返、损坏、缺 manifest、运行中拒绝、prune |
| P4-2.4 数据文档 | ✅ 2026-12-03 | `docs/runbook.md` 第 5 节 | 备份/恢复/保留策略/密钥风险/恢复后验证 |
| P4-3.1 错误边界 | ✅ 2026-12-03 | `artifacts/e2e/crash-boundary.png`、`p4-3-resilience.txt` | `?crash=1` 兜底页；复制诊断/重新加载；单测 + e2e |
| P4-3.2 重连策略 | ✅ 2026-12-03 | `p4-3-resilience.txt` | 指数退避 500ms→8s、8 次、20% 抖动；16 个策略测试 |
| P4-3.3 自动重连 | ✅ 2026-12-03 | `p4-3-resilience.txt`、`reconnect-*.png` | 杀 Server → 重连中 → 重启 → 已连接；有历史消息的会话恢复 |
| P4-3.4 诊断导出 | ✅ 2026-12-03 | `p4-3-resilience.txt`、`diagnostics-panel.png` | 本地环形缓冲 50 条；Key/token 脱敏；复制/下载/清空 |
| P4-4.1 升级手册 | ✅ 2026-12-03 | `docs/upgrade-runbook.md` | 升级前/备份/重建/构建/回归/回滚/证据模板 |
| P4-4.2 无网络演练 | ✅ 2026-12-03 | `artifacts/upgrade/20261203T015427Z/manifest.json`、`p4-4-rehearsal.txt` | 最终源码：7 步全成功；单测 191；e2e PASS；install 119s / CLI 52s |
| P4-4.3 实网升级 | ✅ 2026-12-03（no-op） | `artifacts/phase4/p4-4-rehearsal.txt` | 上游 `main` HEAD = 锁定 `a4b4445`，无新版本可升级；记录 live check |
| P4-4.4 差异报告 | ✅ 2026-12-03（空差异） | `p4-4-rehearsal.txt` | 升级前后 commit 相同，差异为空；无核心/UI 适配变更 |
| P4-5.1 运行手册/FAQ | ✅ 2026-12-03 | `docs/runbook.md` | 三问、启动/状态/日志、备份恢复、升级入口、故障表 |
| P4-5.2 Windows 启动（可选） | ✅ 2026-12-03 | `scripts/start-dcode.cmd` | CRLF/ASCII 入口；`cmd /c --help` 实测通过 |
| P4-6.1 dogfooding 启动 | 🟡 2026-12-03 | `progress/dogfooding.md` | 时间门控至 2026-12-17 |
| P4-6.2 问题修复 | ⬜ | — | 持续 |
| P4-6.3 G4 收口 | ⬜ | — | 最早 2026-12-17 |

## 3. 详细步骤

### P4-0.1 基线复核与计划落库 ✅

- **动作**：复核 P0–P3；建立 Phase 4 计划；从 `main` 切 `phase/4-stability`；打 `p4-start`；同步 roadmap/status/AGENTS。
- **验证**：
  - `pnpm --filter @dcode/ui test` → 26 文件 / 165 测试通过；
  - `bash scripts/build-dcode-ui.sh` → 成功；
  - `bash scripts/e2e-smoke.sh` → PASS（perf load 171ms / 19,919 节点 / 60fps）；
  - `bash scripts/e2e-visual.sh` → 24 张零差异；
  - `bash scripts/verify-references.sh` → 通过。
- **证据**：`artifacts/phase4/baseline-2026-12-03.txt`；git tag `p4-start`。
- **回滚**：文档提交可 revert；分支可删除；tag 可删除。
- **提交**：`docs(p4): plan phase 4 stability`。

### P4-0.2 运行版本清单 ✅

- **动作**：
  1. `workbench/apps/dcode-ui/package.json` 增加 `version`（与 `appVersion` 保持一致，Phase 4 从 `0.4.0` 起）；
  2. `scripts/build-dcode-ui.sh` 构建后写 `dist/version.json`：`app`、`version`、`gitCommit`、`gitBranch`、`gitDirty`、`builtAt`、`coreVersion`、`nodeVersion`；
  3. UI 新增 `src/app/version.ts`（解析/格式化纯函数）与设置页“关于”区块：显示 UI 版本、构建 commit（短）、构建时间、核心版本、协议版本（运行时从 `/api/server-info` 读取）；
  4. 读取失败时显示“开发模式/未知”，不阻塞设置页。
- **验证**：`pnpm --filter @dcode/ui test`；`curl -s http://127.0.0.1:3030/version.json`；Playwright 打开设置页断言“关于”和 commit 短哈希。
- **证据**：`artifacts/phase4/p4-0-2-version.json`、`artifacts/e2e/settings-about.png`。
- **回滚**：删除版本区块不影响主流程；`version.json` 为构建产物，可随时重建。
- **提交**：`feat(ui): expose build and core version`。

### P4-0.3 核心边界校验 ✅

- **动作**：
  1. 新增 `scripts/verify-core-boundary.sh`：以 `references/zcode/.dcode-manifest.sha256` 为基准，校验 `workbench/.work/zcode` 中所有核心源文件；
  2. 排除 `apps/dcode-ui/`（我们的 UI）、`node_modules/`、`dist/`、`coverage/`、`.turbo/`；
  3. 同时校验 `.work/zcode/.dcode-source.json` 与 `references/LOCK.md` 的 commit 一致；
  4. 新增 `scripts/test-core-boundary.sh`：临时夹具验证“一致 → PASS、篡改 → FAIL、缺失 → FAIL”。
- **验证**：`bash scripts/verify-core-boundary.sh`；`bash scripts/test-core-boundary.sh`。
- **证据**：`artifacts/phase4/p4-0-3-core-boundary.txt`。
- **回滚**：纯新增脚本；删除即可。
- **提交**：`test(core): verify working copy core boundary`。

### P4-0.4 dogfooding 记录机制

- **动作**：建立 `progress/dogfooding.md`：
  - 起止日期（2026-12-03 → 2026-12-17）；
  - 严重度：P0 阻断（无法启动/丢数据/核心会话不可用）、P1 主要（关键功能不可用/需重启绕过）、P2 次要（体验/噪音）、P3 建议；
  - 每日记录表与问题模板（ID、日期、场景、现象、复现、临时绕过、关联任务、状态）；
  - 种子问题：连接不自动重连、无备份工具、启动无日志/状态、版本不可见、核心 task-index 校验噪音、SQLite WAL 备份一致性。
- **验证**：文档评审；`progress/status.md` 增加入口。
- **证据**：`progress/dogfooding.md`。
- **提交**：`docs(p4): start dogfooding log`。

### P4-1.1 环境体检 `doctor` ✅

- **动作**：新增 `scripts/doctor.mjs` + `scripts/doctor.sh`：
  - Node/pnpm 版本、`.tools/activate.sh`、参考目录与 LOCK、工作副本 commit、server dist、UI dist + `version.json`、runtime host、数据/工作区可写、端口 3030 状态（空闲或健康）、git 工作区是否干净（WARN）；
  - 不读取/打印 `provider_config.json` 内容，只检查存在性；
  - 输出表格；`--json` 输出机器可读结果；FAIL 时退出码 1。
- **验证**：正常实跑 PASS/合理 WARN；临时移动一个必需文件得到 FAIL；`--json` 可被 `node -e` 解析。
- **证据**：`artifacts/phase4/p4-1-1-doctor.txt`。
- **提交**：`feat(scripts): add environment doctor`。

### P4-1.2 运行健康检查 `healthcheck` ✅

- **动作**：新增 `scripts/healthcheck.mjs` + `.sh`：
  - 默认 `http://127.0.0.1:3030`，支持 `--base`、`--timeout`、`--json`；
  - 请求 `/api/server-info`，校验 `version`、`protocolVersion`、workspaces；
  - 请求 `/` 与 `/version.json`，校验 UI 可访问且版本文件可解析；
  - 可选 `--expect-core-version` 与 `.work/zcode/package.json` 对比；
  - 未运行时输出启动提示。
- **验证**：启动隔离实例后 PASS；停止后 FAIL；错误端口 FAIL。
- **证据**：`artifacts/phase4/p4-1-2-healthcheck.txt`。
- **提交**：`feat(scripts): add runtime healthcheck`。

### P4-1.3 启动加固：端口与运行清单 ✅

- **动作**：
  - `start-dcode.sh` 启动前检查端口（Node `net` 探测）；占用且非 dcode → 失败并提示 `PORT=...`；
  - 写 `workbench/.work/run/dcode.json`：`pid`、`port`、`workspace`、`dataDir`、`uiVersion`、`coreVersion`、`startedAt`；
  - `trap` 在退出时删除运行清单（仅当 pid 匹配）。
- **验证**：隔离端口/数据/workspace 启动；清单字段正确；kill 后清单清理；端口占用时启动失败。
- **证据**：`artifacts/phase4/p4-1-3-startup.txt`。
- **提交**：`feat(scripts): harden startup with run manifest`。

### P4-1.4 日志落盘与轮转 ✅

- **动作**：
  - 启动时将 stdout/stderr 同时写入 `workbench/.work/logs/dcode-YYYYMMDD-HHmmss.log`（`tee`）；
  - 启动前按大小轮转：>10MB 时保留最近 3 份（`dcode.log.1..3`）；
  - `--no-log` 保持纯前台输出；
  - 日志目录 gitignored。
- **验证**：启动后日志文件存在且包含 server 启动行；构造 >10MB 假日志触发轮转；`--no-log` 不生成新文件。
- **证据**：`artifacts/phase4/p4-1-4-logs.txt`。
- **提交**：`feat(scripts): persist and rotate server logs`。

### P4-1.5 `status` / `stop` 命令 ✅

- **动作**：新增 `scripts/status-dcode.sh`、`scripts/stop-dcode.sh`：
  - `status`：读运行清单 + healthcheck，输出 pid/port/版本/workspace/健康状态；
  - `stop`：校验 pid 与命令行，发送 SIGTERM，等待退出，清理清单；重复执行安全；
  - Windows 下使用 `taskkill /PID` 兜底。
- **验证**：start → status PASS → stop → status 显示未运行 → 再 stop 安全。
- **证据**：`artifacts/phase4/p4-1-5-lifecycle.txt`。
- **提交**：`feat(scripts): add status and stop commands`。

### P4-2.1 数据备份 ✅

- **动作**：新增 `scripts/backup-data.sh`：
  - 默认数据目录 `workbench/.work/zcode-data`，输出 `workbench/.work/backups/dcode-data-<UTC时间>.tar.gz`；
  - 生成同名 `.manifest.json`：时间、dcode UI 版本、核心 commit、文件数、总大小、归档 SHA-256、每个文件 SHA-256；
  - 默认检查服务是否运行（healthcheck），运行中拒绝；`--force` 显式覆盖并提示风险；
  - `--prune N` 默认保留 10 份。
- **验证**：真实数据备份成功；manifest 哈希可复算；运行中拒绝；`--force` 可执行。
- **证据**：`artifacts/phase4/p4-2-1-backup.txt`。
- **提交**：`feat(scripts): add data backup with manifest`。

### P4-2.2 数据恢复 ✅

- **动作**：新增 `scripts/restore-data.sh <archive>`：
  - 校验归档 SHA-256 与 manifest；
  - 检查服务是否运行（运行中拒绝）；
  - 恢复前自动对当前数据做一次安全备份；
  - 解压到临时目录 → 校验每个文件哈希 → 旧目录改名 `zcode-data.before-restore-<ts>` → 移入新目录；
  - 要求 `--yes` 或交互确认。
- **验证**：备份→修改文件→恢复→哈希一致；损坏包拒绝；运行中拒绝。
- **证据**：`artifacts/phase4/p4-2-2-restore.txt`。
- **提交**：`feat(scripts): add verified data restore`。

### P4-2.3 数据工具自测 ✅

- **动作**：新增 `scripts/test-data-tools.sh`：在临时目录构造数据夹具，执行备份/恢复往返、篡改归档、缺 manifest、运行中拒绝等用例；输出 PASS/FAIL 与退出码。
- **验证**：`bash scripts/test-data-tools.sh` → PASS。
- **证据**：`artifacts/phase4/p4-2-3-data-tools.txt`。
- **提交**：`test(scripts): add backup restore self-test`。

### P4-2.4 数据运维文档 ✅

- **动作**：更新 `docs/runbook.md`：备份/恢复/保留策略/运行中一致性风险/恢复后验证；README 增加入口。
- **验证**：照文档完成一次备份→恢复（隔离数据目录）；命令与输出一致。
- **证据**：`artifacts/phase4/p4-2-4-runbook-data.txt`。
- **提交**：`docs(p4): document backup and restore`。

### P4-3.1 全局错误边界 ✅

- **动作**：新增 `src/app/ErrorBoundary.tsx`；`main.tsx` 包裹 `<App />`；兜底页显示错误摘要、复制诊断、重新加载；新增 `?crash=1` 夹具抛错；样式与现有 token 一致。
- **验证**：单测（错误摘要格式化）；e2e 打开 `?crash=1` 断言兜底页、复制按钮、重新加载。
- **证据**：`artifacts/e2e/crash-boundary.png`。
- **提交**：`feat(ui): add global error boundary`。

### P4-3.2 重连策略与状态 ✅

- **动作**：新增 `src/zcode/reconnect.ts`：`nextReconnectDelay(attempt, {base, max, jitter})`、`MAX_ATTEMPTS`；`ConnectionStatus` 增加 `reconnecting`；状态栏/topbar 显示“重连中 N/10”；失败达上限转 `error`。
- **验证**：单测覆盖指数、上限、抖动范围、取消；UI 状态渲染断言。
- **证据**：`artifacts/phase4/p4-3-2-reconnect.txt`。
- **提交**：`feat(ui): add reconnect policy and status`。

### P4-3.3 断线自动重连与会话恢复 ✅

- **动作**：`ZCodeSessionClient` 监听连接关闭/错误；按策略重连；重连后重新 hello/initialize/ensureProject/subscribe，恢复上次 session（`restoreSession`）；避免重复订阅与定时器泄漏；`close()` 取消重连。
- **验证**：e2e 启动隔离 Server → 打开页面 → 结束 Server 进程 → 重新启动 → 断言状态从“重连中”回到“已连接”、历史消息仍在、可继续发送。
- **证据**：`artifacts/e2e/reconnect.png`、`artifacts/phase4/p4-3-3-reconnect.txt`。
- **提交**：`feat(ui): auto reconnect and restore session`。

### P4-3.4 诊断信息导出 ✅

- **动作**：`src/app/diagnostics.ts`：localStorage 环形缓冲（最近 50 条连接/错误事件）；设置页“诊断”区块：复制/下载 JSON（版本、UA、连接历史、最近错误；脱敏，不含 Key/消息正文）；可清空。
- **验证**：单测（环形、脱敏）；e2e 断言导出内容不含 `apiKey`。
- **证据**：`artifacts/phase4/p4-3-4-diagnostics.txt`。
- **提交**：`feat(ui): add diagnostics export`。

### P4-4.1 升级手册 ✅

- **动作**：新增 `docs/upgrade-runbook.md`：升级前（备份/记录 LOCK/确认工作区干净）、更新参考（`scripts/update-references.sh`）、重建工作副本、安装/构建、自动化回归、手工验收、回滚（旧副本/旧 tag）、证据模板。
- **验证**：按手册在“当前锁定版本”走一遍无网络流程；命令可复制执行。
- **证据**：`docs/upgrade-runbook.md`、`artifacts/phase4/p4-4-1-upgrade-doc.txt`。
- **提交**：`docs(p4): add upgrade runbook`。

### P4-4.2 无网络升级流水线演练 ✅

- **动作**：新增 `scripts/rehearse-upgrade.sh`：
  - 在 `workbench/.work/upgrade-<ts>/` 从 `references/zcode` 重建干净工作副本；
  - 同步 dcode UI、`pnpm install --frozen-lockfile`、构建 server/CLI/UI；
  - 以隔离端口/数据/workspace 跑单测 + 冒烟；
  - 产出 `manifest.json`（参考 commit、UI commit、耗时、测试结果、日志路径）。
- **验证**：完整跑通一次；失败时保留现场与日志，退出码非 0。
- **证据**：`artifacts/upgrade/<ts>/manifest.json`。
- **提交**：`feat(scripts): add upgrade rehearsal pipeline`。

### P4-4.3 实网升级演练 ✅（no-op：上游未变化）

- **动作**：确认网络/GitHub 可用与用户同意后，运行 `scripts/update-references.sh` 更新到上游最新；记录 LOCK 变化；执行 P4-4.2 演练；如失败，按手册回滚旧工作副本与 LOCK。
- **验证**：升级后单测/构建/冒烟/视觉全绿；或明确记录失败原因并回滚。
- **证据**：`artifacts/upgrade/<ts>/`、`references/LOCK.md` 变更提交。
- **提交**：`chore(refs): rehearse upstream upgrade to <short>`（仅在成功或明确记录时）。

### P4-4.4 升级差异与边界复核 ✅（空差异）

- **动作**：对比升级前后 LOCK 与核心文件清单；输出变更文件/包清单与影响面（UI 依赖的协议/服务是否变化）；运行 `scripts/verify-core-boundary.sh`。
- **验证**：差异报告可读；边界校验通过。
- **证据**：`artifacts/upgrade/<ts>/diff-report.md`。
- **提交**：`docs(p4): record upgrade diff`。

### P4-5.1 日常运行手册/FAQ ✅

- **动作**：重写 `docs/runbook.md` 日常章节：doctor/start/status/logs/stop/backup/restore/upgrade/常见故障；README 快速开始同步；增加“数据在哪/如何恢复/如何升级”三问。
- **验证**：按手册从零执行关键命令；每步有预期输出。
- **证据**：`artifacts/phase4/p4-5-1-runbook.txt`。
- **提交**：`docs(p4): refresh daily runbook`。

### P4-5.2 Windows 一键启动（可选）✅

- **动作**：新增 `scripts/start-dcode.cmd` 调用 Git Bash；说明桌面快捷方式创建方法。
- **验证**：双击/命令行运行 `.cmd` 可启动。
- **提交**：`chore(scripts): add windows launcher`。

### P4-6.1 两周 dogfooding 启动

- **动作**：从 2026-12-03 起，每天至少一次真实使用；记录场景、问题、绕过、修复；每周复盘一次。
- **验证**：`progress/dogfooding.md` 有连续日期记录；问题有 ID 与状态。
- **证据**：`progress/dogfooding.md`。

### P4-6.2 dogfooding 问题修复

- **动作**：每个 P0/P1 问题：记录 → 复现 → 修复 → 测试/证据 → 更新日志；P2/P3 排期或明确不做。
- **验证**：问题状态闭环；回归命令通过。
- **证据**：对应 `artifacts/phase4/` 与提交。

### P4-6.3 G4 复盘与收口

- **动作**：统计使用天数、阻断次数、修复数、剩余风险；全量回归；更新状态报告；`main` 已是 RC；G4 通过后打 `phase-4-done` + 当时产品版本（Phase 9 收口为 0.9.0，tag `v0.9.0` 已于 2026-12-04 补打）。
- **验证**：见第 5 节 Gate 清单。
- **提交**：`docs(p4): close phase 4 gate` + tag。

## 4. 验证策略

| 层级 | 手段 | 适用 |
| --- | --- | --- |
| 单元 | Vitest 纯函数/渲染测试 | 版本格式化、重连退避、诊断脱敏、错误摘要 |
| 脚本自测 | `scripts/test-*.sh` 临时夹具 | 核心边界、备份/恢复、doctor 负例 |
| 集成 | `scripts/e2e-smoke.sh`（mock LLM + 隔离 Server + Edge） | 启动、设置页、重连、崩溃兜底 |
| 生命周期 | 隔离端口/数据/workspace 启停 | start/status/stop/logs/healthcheck |
| 视觉 | `scripts/e2e-visual.sh` 48 张基线（Phase 8 后） | UI 改动回归 |
| 升级 | `scripts/rehearse-upgrade.sh` + 实网演练 | 上游兼容性 |
| 手工 | 真实模型 + 真实仓库每日使用 | dogfooding |

每项最低门槛：

1. `pnpm --filter @dcode/ui test` 全绿；
2. `pnpm --filter @dcode/ui build` 成功；
3. 相关脚本自测/e2e/截图证据；
4. `progress/status.md` 与本计划更新；
5. 独立提交；核心边界校验通过。

## 5. Gate G4 检查清单（工程项完成，时间门控待 2026-12-17）

- [x] P4-0.x：版本清单、核心边界、dogfooding 记录机制完成。
- [x] P4-1.x：doctor/healthcheck/start/status/stop/logs 可用，隔离生命周期验证通过。
- [x] P4-2.x：备份/恢复/自测/文档完成，往返一致。
- [x] P4-3.x：错误边界、重连策略、自动重连与会话恢复、诊断导出完成。
- [x] P4-4.x：升级手册、无网络演练、实网检查、差异报告完成；失败可回滚。
- [x] P4-5.x：运行手册可照做；README 同步；Windows 入口可用。
- [ ] 连续两周（2026-12-03 → 2026-12-17）日常使用无阻断；问题闭环。
- [ ] 最终回归：单测/构建/e2e 冒烟/韧性/视觉/数据/启动/核心边界全绿（工程回归已跑，时间窗结束复核）。
- [ ] `progress/status.md`、`docs/status-report.md`、`experience/log.md` 最终同步；`main` 已为 RC（`phase-4-rc`）；G4 通过后打 `phase-4-done` + 当时产品版本（当前 0.9.0，tag `v0.9.0` 已于 2026-12-04 补打）。

> 预验收与详细证据：[docs/phase-4-gate.md](../docs/phase-4-gate.md)。

## 6. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 备份期间 SQLite 仍在写入 | 备份不一致 | 默认要求停止服务；`--force` 明确风险；恢复前再备份 |
| 自动重连引入重复订阅/定时器泄漏 | 消息重复、内存增长 | 重连前清理 disposers/定时器；e2e 杀进程验证；单测覆盖取消 |
| 日志落盘影响前台体验/磁盘 | 磁盘占满 | 默认 10MB 轮转、保留 3 份；`--no-log` 可关 |
| 升级演练耗时长/依赖网络 | 阻塞 | 先做无网络流水线；实网演练单独窗口，失败回滚旧副本 |
| 核心日志噪音被误判为我们的 bug | 排障跑偏 | dogfooding 记录标注“核心只读/噪音”；不修改核心 |
| 两周 dogfooding 时间不足 | G4 无法按时 | 从今日开始记录；Gate 以实际连续使用天数为准，不提前宣称通过 |
| 脚本在 Windows/Git Bash 差异 | 行为不一致 | 统一用 Node 做网络/JSON/哈希；bash 只做编排；每个脚本实际跑 |

## 7. 变更记录

- 2026-12-03：创建 Phase 4 计划；完成 P4-0.1 基线复核；建立 `phase/4-stability` 分支与 `p4-start` tag。
- 2026-12-03：P4-0.4 完成：dogfooding 记录机制与问题台账建立。
- 2026-12-03：P4-0.2 完成：运行版本清单与设置页“关于”。
- 2026-12-03：P4-0.3 完成：核心边界校验脚本、自测与文档；实跑通过。
- 2026-12-03：P4-1.1 完成：doctor 环境体检（18 项，JSON/deep），自测与负例通过。
- 2026-12-03：P4-1.2 完成：healthcheck（server-info/UI/version.json/核心版本），隔离启停自测通过。
- 2026-12-03：第一批收口：P4-0.1–0.4、P4-1.1–1.2 完成；tag `p4-foundation`、`p4-observability`；178 单测、doctor 20 OK、e2e PASS、视觉 24 张零差异；证据 `artifacts/phase4/batch1-final-2026-12-03.txt`。
- 2026-12-03：P4-1.3–1.5 完成：端口预检、运行清单（Windows 监听 PID）、日志落盘/10MB 轮转、status/stop；`test-startup.sh` 5 组用例通过。
- 2026-12-03：P4-2.1–2.4 完成：备份/恢复/自测/文档；真实数据备份 PASS。
- 2026-12-03：P4-3.1–3.4 完成：错误边界、重连策略、自动重连与会话恢复、诊断导出；韧性 e2e PASS。
- 2026-12-03：P4-4.1–4.4 完成：升级手册、无网络完整演练（184 单测 + e2e）、实网检查（上游未变化，no-op）、差异为空。
- 2026-12-03：P4-5.1/5.2 完成：运行手册/FAQ 刷新、Windows `.cmd` 启动入口实测通过。
