# dcode 状态报告（2026-12-02）

> 这是阶段性交付说明，供验收。**不掩盖未完成项**；Gate 状态按主执行计划判定。

## 1. 结论

- **G0（Phase 0 调研/决策）**：✅ 通过，tag `phase-0-done`。
- **G1（Phase 1 MVP）**：✅ 通过，tag `phase-1-done`。
- **G2（Phase 2 能力对齐）**：✅ 通过，tag `phase-2-done`（真实模型、MCP、会话、Skills/Commands、检查点回滚、子 Agent、上下文、Provider 设置均可用；跨进程冒烟通过）。详细计划：[plans/phase-2-capabilities.md](../plans/phase-2-capabilities.md)。
- **G3（Phase 3 UI/UX）**：🟡 进行中（分支 `phase/3-polish`）；计划拆 17 个增量，已具备主题/diff/轨迹搜索/基础快捷键，待做 Markdown、代码块/高亮、轮次分组、长会话性能、命令面板与视觉基线。计划：[plans/phase-3-polish.md](../plans/phase-3-polish.md)。
- **G4（Phase 4 稳定）**：🟡 部分完成（单进程静态托管、启动脚本、运行手册；升级演练/备份工具/两周 dogfooding 未完成）。

**可运行产物**：`http://127.0.0.1:3030`，ZCode Server 直接托管 dcode UI。

## 2. 完成矩阵

| 项 | 状态 | 证据 |
| --- | --- | --- |
| ZCode 核心零修改 | ✅ | `scripts/verify-references.sh` 通过；工作副本为 `.work` |
| 新 UI 壳 + `@zcode/client` | ✅ | `workbench/apps/dcode-ui` |
| 连接/握手/项目/建会话/发消息 | ✅ | S1 日志；浏览器验证 |
| 流式回复与轮次状态 | ✅ | `dcode-ui-connected.png` |
| 工具卡（成功/错误/参数/结果） | ✅ | `dcode-ui-tool-card.png` |
| 审批（Allow once/Allow always/Deny） | ✅ | 真实 Edit 审批；`resolveInteraction` |
| diff 展示 | ✅ | 真实 Edit 后 `file_diff`；`dcode-ui-diff.png` |
| 单会话刷新恢复 | ✅ | 刷新后标题/历史恢复 |
| 会话管理（列表/切换/重命名/归档/搜索） | ✅ | sessions-index + `renameSession` + task archive/unarchive |
| 模型列表与切换 | ✅ | `modelSelectionService` + `switchModelConfig` |
| Provider 设置页 | ✅ | 模板 + Key + BaseURL 创建/更新；隔离实例落盘校验 |
| token/上下文用量 | ✅ | 状态栏 + 上下文面板（缓存/组成/累计）；compact 标记 |
| 计划面板 | ✅ | snapshot.plan 展示 |
| 轨迹视图与搜索 | ✅ | `轨迹` tab + 过滤 |
| 暗色/亮色主题 | ✅ | `dcode-ui-dark.png`；localStorage 持久化 |
| 单进程静态托管 | ✅ | 3030 直接提供 UI |
| 启动脚本/运行手册 | ✅ | `scripts/start-dcode.sh`；脚本启动后发送“你好”收到 mock 回复 |
| MCP/工具可见性 | ✅ | 服务器状态/工具数/失败原因 + 实际调用工具名/次数/状态；真实 documents 调用验证 |
| Skills/Commands 管理 | ✅ | 15 Skills / 8 Commands 可见；命令可填入输入框；4 个归一化单测 |
| 检查点/回滚 UI | ✅ | 预览 safe/unsafe/ignored + 冲突禁用 + 显式确认；真实写入后回滚删除 |
| 子 Agent 可视化 | ✅ | `subagent` 只读卡片 + 状态栏统计；真实 Explore 子 Agent 验证 |
| 自动化 Playwright 套件 | ✅ | `scripts/e2e-smoke.sh`：连接/发送/新建会话/能力页/设置页/上下文；51 个单测 |
| 真实 Provider 配置路径 | ✅ | 内置模板 + Key 加载模型；`docs/research/provider-config-verification.md` |
| 真实模型验证 | ✅ | DeepSeek `deepseek-v4-pro`：读取、写入+审批、UI 展示；`artifacts/real-model/` |
| 升级演练/备份工具 | ⚠️ | 仅文档，未执行完整演练 |
| 两周 dogfooding | ❌ | 未开始 |

## 3. 已实现的关键流程

1. **启动**：`scripts/start-dcode.sh` → ZCode Server（3030）+ 静态 dcode UI。
2. **连接**：`connectViaWebSocket` → V4 hello/clientHello → 项目归属。
3. **会话**：sessions-index 列表；创建/切换/恢复；重命名；归档/恢复归档；标题搜索；localStorage 记住上次会话。
4. **对话**：sendText → snapshot/delta → 时间线；流式文本；轮次耗时。
5. **工具**：toolCall 行 → 工具卡；成功/错误/参数/结果。
6. **审批**：pendingInteractions → 审批面板 → resolveInteraction → 工具继续执行。
7. **diff**：`output.display.kind=file_diff` → diff 视图（+/- 行）。
8. **模型**：provider/model 下拉；`switchModelConfig`。
9. **轨迹**：按行类型展示；搜索过滤。
10. **真实模型**：DeepSeek `deepseek-v4-pro` 读取文件、写入文件（审批 `allowOnce`）、读回确认；UI 显示工具卡、结果与用量。
11. **MCP 状态**：顶部“能力”标签/左侧“插件”入口；6 个 server、连接状态、工具数、失败原因；刷新重新连接。
12. **能力页**：MCP / Skills / Commands 三个分区；Skills 15 个、Commands 8 个可见；命令“填入”到输入框。
13. **检查点回滚**：轮分隔条显示文件改动统计与“回滚文件”；先预览 safe/unsafe/ignored，冲突时禁止确认；确认后恢复/删除文件，轮状态变为“已回滚”。
14. **子 Agent**：`subagent` 行渲染为只读卡片（类型/状态/摘要/耗时/后台/子会话）；状态栏显示运行与结束数量。
15. **MCP 调用追溯**：能力页按 `mcp__server__tool` 聚合实际调用（次数/成功/失败/最后状态）；注明服务器清单不等于会话可用集合。
16. **上下文与压缩**：状态栏“上下文 N%”打开明细（缓存/组成占比/累计）；`/compact` 生成“已压缩（手动/自动）”标记，显示压缩前后 token 与释放量。
17. **Provider 设置**：设置页列出账户/模板/内置 Provider；可用模板 + Key（+ 可选 BaseURL）创建，或更新已有个人 Provider 的 Key/BaseURL；保存后刷新模型下拉。
18. **跨进程冒烟**：`scripts/e2e-smoke.sh` 启动 mock LLM + 隔离 dcode Server + 本机 Edge，覆盖连接、发送/流式回复、新建会话、能力页、设置页、上下文面板。

## 4. 证据位置

- 截图：`artifacts/ux-baseline/`（gitignore）
  - `dcode-ui-shell.png`、`dcode-ui-connected.png`、`dcode-ui-tool-card.png`、`dcode-ui-diff.png`、`dcode-ui-standalone.png`、`dcode-ui-dark.png`
- 事件流：`artifacts/spikes/s1-connect.log`
- 真实模型：`artifacts/real-model/p2-0-deepseek.log`、`p2-0-deepseek-approval.log`、`ui-observation.txt`
- MCP 视图：`artifacts/real-model/p2-5-mcp-view.txt`
- 会话管理：`artifacts/real-model/p2-2-session-management.txt`
- 能力页：`artifacts/real-model/p2-6-capabilities.txt`
- 检查点回滚：`artifacts/real-model/p2-7-rewind.txt`
- 子 Agent：`artifacts/real-model/p2-8-subagent.txt`
- MCP 工具追溯：`artifacts/real-model/p2-5-mcp-tools.txt`
- 上下文与压缩：`artifacts/real-model/p2-3-context.txt`
- Provider 设置：`artifacts/real-model/p2-1-provider-ui.txt`
- 跨进程冒烟：`artifacts/e2e/phase2-smoke.txt`、`phase2-smoke.log`、`phase2-smoke.png`
- 研究：`docs/research/`
- 计划：`plans/`
- 经验：`experience/log.md`

## 5. 已知限制

1. **模型**：DeepSeek 官方 API 已实机验证；其他 Provider、自定义端点、限流/错误分支未验证。
2. **Provider UI 边界**：内置模板可完全在 UI 配置；任意自建模型清单仍走 `provider_config.json`。
3. **测试**：跨进程冒烟覆盖 6 条关键 UI 路径；11 个文件 / 51 个 Vitest 单元测试。
4. **MCP 清单**：核心未暴露完整工具清单，能力页只展示实际发生过的调用。
4. **多会话**：重命名/归档/搜索已有；无批量操作、置顶、导出/导入。
5. **数据**：会话恢复依赖 ZCode 数据目录；无导出/导入 UI。
6. **Windows**：源码运行需绕过 cmake/VS；依赖安装包 runtime host。
7. **性能**：大 diff/长轨迹未做虚拟滚动。

## 6. 建议的下一步（按优先级）

1. **Phase 3 打磨**：虚拟滚动、Markdown/代码高亮、布局记忆、更多快捷键。
2. **Phase 4**：升级演练、备份/恢复工具、连续 dogfooding。
3. **持续回归**：每次改动后跑 `bash scripts/e2e-smoke.sh` 与 UI 单测。

## 7. 验收方式

```bash
bash scripts/start-dcode.sh
# 浏览器打开 http://127.0.0.1:3030
```

建议验收路径：

1. 左侧会话列表 → 切换历史会话。
2. 新建会话 → 输入消息 → 观察流式回复与用量。
3. 触发工具（需 mock/真实模型）→ 查看工具卡。
4. 触发审批 → Allow once → 查看 diff。
5. 刷新页面 → 会话恢复。
6. 切换暗色主题。

## 8. 可追溯性检查（2026-12-02）

| 检查项 | 结果 |
| --- | --- |
| `main` 工作区 | 干净，无未提交改动 |
| 阶段 tag | `phase-0.1-init`、`adr-001-accepted`、`phase-0-done`、`phase-1-done`、`mvp-0.2`、`p2-start`（均为 annotated tag；本次验证后追加 `p2-real-model`） |
| 参考源码完整性 | `bash scripts/verify-references.sh` 通过 |
| 单元测试 | `pnpm --filter @dcode/ui test`：11 文件 / 51 测试通过 |
| 跨进程冒烟 | `bash scripts/e2e-smoke.sh`：EXIT 0 |
| 文档阶段一致性 | `AGENTS.md`、`plans/roadmap.md`、`progress/status.md` 已同步到 Phase 2 |
| Phase 2 计划 | `plans/phase-2-capabilities.md`（逐项状态 + 验证 + Gate 清单） |
| 真实 Provider 配置 | `docs/research/provider-config-verification.md`（配置层 + 实机证据） |
| 真实模型验证 | `artifacts/real-model/`（读取、写入+审批、UI 观察） |
| MCP 状态视图 | `artifacts/real-model/p2-5-mcp-view.txt` |
| 会话管理 | `artifacts/real-model/p2-2-session-management.txt` |
| 能力页 | `artifacts/real-model/p2-6-capabilities.txt` |
| 检查点回滚 | `artifacts/real-model/p2-7-rewind.txt` |
| 子 Agent | `artifacts/real-model/p2-8-subagent.txt` |
| MCP 工具追溯 | `artifacts/real-model/p2-5-mcp-tools.txt` |
| 上下文与压缩 | `artifacts/real-model/p2-3-context.txt` |
| Provider 设置 | `artifacts/real-model/p2-1-provider-ui.txt` |
| 跨进程冒烟 | `artifacts/e2e/phase2-smoke.txt` |

说明：`mvp-0.2` tag 打在能力增量合并点；其后的文档补充提交不改变功能基线。
