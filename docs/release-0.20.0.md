# dcode 0.20.0 发布说明

> 日期：2026-12-25
> 阶段：Phase 27 无工作区对话与模型自主网页搜索
> 分支：`phase/27-chat` → `main`
> 版本 tag：`phase-27-done` / `v0.20.0`（annotated，指向产品构建提交 `17a8960`）
> 产品构建提交：`17a89609aea0ab96706cf359b2c013ef8c267fff`
> 范围：对话模式、桌面聊天服务与加密存储、网页搜索适配与工具调用编排、相关 UI 与验证/打包契约；核心 Agent 零修改。

## 主要变化

- **无工作区对话正式上线**：对话模式（`Ctrl+2`）接入独立 `ChatService` / `ChatStore`、独立会话历史与草稿、流式输出、停止/重试、`[[S1]]` 引用编号与来源抽屉；不依赖项目目录，也不调用 Code Agent，与 Code/工作模式隔离。
- **模型自主决定网页搜索（[ADR-014](adr/ADR-014-model-driven-web-search-tool.md)）**：向当前对话模型提供 `web_search(query)` 函数工具，支持 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 三种协议的非流式工具决策。`auto` 不再使用本地关键词正则门禁，也不再默认弹窗让用户决定是否搜索；模型不调工具就零搜索请求，模型调工具就按模型生成的检索词查询。
- **三档语义清晰、用户可控**：`auto` 由模型按需判断（默认）；`always` 固定每轮检索但优先采用模型查询词；`off` 不调用搜索规划与检索。用户明确说「不要联网」时硬保护优先，绝不发搜索请求。新增「每次搜索前让我确认检索词」（`confirmBeforeSearch`，默认 `false`）可选开关，打开后沿用可编辑检索词与「记住选择」确认弹窗。
- **独立搜索凭据与多协议降级（[ADR-012](adr/ADR-012-workspace-free-chat.md)、[ADR-013](adr/ADR-013-standalone-search-credentials.md)）**：DeepSeek（默认）与智谱搜索 Key 按服务独立以 `safeStorage` / Windows DPAPI 密文保存，与 Code Provider 解耦。聊天模型不支持工具调用或决策请求失败时给出明确提示并降级为直接回答，不静默伪造已核实结论。
- **证据与来源质量**：DeepSeek 长摘要 `summary` 映射为传给模型的 `evidence`（界面展示仍用清洗后的 `snippet`）；单轮最多 2 个查询、按 URL 去重并统一编号，部分查询失败保留成功证据；来源快照与检索时间跨重启保留。

## 验证与真实验收

- release 验证矩阵（`profile=release`，`owner=release`）19 个步骤全部有 PASS 证据，汇总索引 `artifacts/release-0.20.0/verification-final.json`（`passedSteps=19/19`）。其中 18 步在产品构建提交 `17a8960` 上以相同 `treeHash`（`82062a58ed76d6a82a318f9632d5d149fdf391c5`）干净工作树全新执行通过（runner 原始报告见索引内 `runReportPath`，含 UI **93 文件 / 690 单测**、UI/桌面类型检查、全仓 lint 0 error、架构 0 violation、核心边界自测与补丁测试、正式桌面构建、桌面三档 DPI、smoke、完整 UX、视觉 **108**、Provider、韧性、真实长 Bash、redesign 与桌面八项完整回归）；`core-boundary` 于 `01:44:14Z` 在相同核心源码与补丁清单上全新通过（随后参考快照被另一并行任务更新，核心与补丁输入未变）。UI/桌面 TypeScript 与改动文件 oxlint 0 warning/error 亦通过。
- 桌面完整回归 8/8 通过：58 项契约、staging、生命周期、win-unpacked 启动时序（totalMs 1806ms、中断零孤儿进程）、chat IPC 与加密搜索 Key 重启持久化、包烟测（plugins=11、skills=9、commands=1、mcp=6）与 workspace 重启持久化、ZCode 元数据隔离，以及 `0.20.0` portable 启动时序与便携包持久化。
- 验证过程修复与稳定性说明：发布验收期间为 Windows 文件系统偶发锁补了 `ChatStore.writeJsonAtomic` 的 `EPERM/EBUSY/EACCES` 退避重试（产品加固）；修复了 `chat-thread` 截图偶发捕获下方 Composer `:focus-within` 3px 光晕的非确定性（视觉夹具抑制该光晕，未改动基线图）；完整 UX 的 `/compact` 斜杠填入在整跑中也出现一次既有草稿读取竞态，单独重跑与后续整跑均通过。宿主 WorkBuddy 安全删除/`xargs` 环境块/`TEMP` 反斜杠路径对验证脚本的干扰已在子环境隔离（经验 EXP-0130/0131）。
- 并发参考快照升级隔离：发布验证期间另一个任务将 `references/zcode` 等磁盘参考快照升级至 ZCode 4.2.0（仅参考目录，未重建运行工作副本 `workbench/.work/zcode` 4.0.0），其产生的 `LOCK.md` 等 3 个未提交改动经用户确认完整封存在分支 `chore/reference-snapshots-4.2.0`（提交 `7f25c7f`），未混入 `0.20.0` 产品代码与正式包。在合并该升级并重建运行副本前，`main` 上直接运行 `core-boundary` 会因磁盘参考目录已是 4.2.0 而报版本不一致，属于预期现象。
- 真实用户验收：用户在本机配置真实 DeepSeek Search API Key 实测后确认「功能上还算正常」，并明确要求合并代码、重新打包与做小版本发布。
- 边界说明：AC12 的逐条原文对照记录与独立验收代理报告未单独出具，本版本不宣称独立验收 `passed=true`；G27 按用户实测验收与发布批准收口。

## 桌面发布

- 正式 `0.20.0` ZIP、NSIS、portable 与 win-unpacked 由 `main` 产品构建提交 `17a89609aea0ab96706cf359b2c013ef8c267fff` 重建并发布到根目录 `release/`；包内 `resources/ui/version.json` 实测记录 `gitCommit=17a89609…`、`gitBranch=main`、`gitDirty=false`。
- ZIP（`dcode-0.20.0-win-x64.zip`）：230,114,403 bytes，SHA-256 `7113071c5f16587291ed44af50e44417e648be2130a57418c75cdf18e89a1fdb`。
- NSIS（`dcode-0.20.0-win-x64.exe`）：180,055,148 bytes，SHA-256 `90bd00ab7308ca09797eb931bdc347cf3edfa71826212d48a1cac764a20bf5cb`。
- Portable（`dcode-0.20.0-portable.exe`）：231,392,403 bytes，SHA-256 `c8d68c3901d96018bd055911e25a67342e268aa3b77cd32f824295a619ae7d90`（与桌面八项 portable 测试所用便携包字节一致）。
- 旧 `0.19.0` 正式产物（含此前 Phase 27 预览 portable）已备份到 `artifacts/release-0.20.0/preflight-0.19.0/`。

## 仓库发布

- annotated tag `phase-27-done` / `v0.20.0` 指向产品构建提交 `17a89609aea0ab96706cf359b2c013ef8c267fff`；正式包上传至 [GitHub Release `v0.20.0`](https://github.com/cp990207/dcode/releases/tag/v0.20.0)。

## 已知限制与计费说明

- 仅 Windows x64 验证；桌面包未签名，无自动更新。
- 「工作」模式仍为占位，未接入实际业务。
- 本版本的网页搜索由客户端直接调用 DeepSeek/智谱 **Search API**，每次成功搜索仍按厂商 Search API 价格计费（DeepSeek 公开价 `$0.75 / 1,000` 次成功请求，失败或无结果不计费）；改为模型按需调用可避免关键词误触发造成的浪费。DeepSeek 服务端原生 `deepseek_web_search` 不计搜索费，但限定官方指定模型/端点，本版本未将其作为通用后端。
- 若所选聊天模型不支持 Function Calling，自动档会提示工具调用失败并降级直答；后续可针对具体模型补充适配。
