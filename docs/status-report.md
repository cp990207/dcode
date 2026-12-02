# dcode 状态报告（2026-12-02）

> 这是阶段性交付说明，供验收。**不掩盖未完成项**；Gate 状态按主执行计划判定。

## 1. 结论

- **G0（Phase 0 调研/决策）**：✅ 通过，tag `phase-0-done`。
- **G1（Phase 1 MVP）**：✅ 通过，tag `phase-1-done`。
- **G2（Phase 2 能力对齐）**：🟡 部分完成（会话/模型/用量/计划已接入；MCP/Skills/检查点/子 Agent 未接入）。
- **G3（Phase 3 UI/UX）**：🟡 部分完成（diff/审批/轨迹搜索/主题/快捷键；更细的视觉与性能打磨未做）。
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
| 会话列表与切换 | ✅ | sessions-index；8 个历史会话 |
| 模型列表与切换 | ✅ | `modelSelectionService` + `switchModelConfig` |
| token/上下文用量 | ✅ | 状态栏 |
| 计划面板 | ✅ | snapshot.plan 展示 |
| 轨迹视图与搜索 | ✅ | `轨迹` tab + 过滤 |
| 暗色/亮色主题 | ✅ | `dcode-ui-dark.png`；localStorage 持久化 |
| 单进程静态托管 | ✅ | 3030 直接提供 UI |
| 启动脚本/运行手册 | ✅ | `scripts/start-dcode.sh`；脚本启动后发送“你好”收到 mock 回复 |
| MCP/工具可见性 | ❌ | 未实现 |
| Skills/Commands 管理 | ❌ | 未实现 |
| 检查点/回滚 UI | ❌ | 未实现 |
| 子 Agent 可视化 | ❌ | 未实现 |
| 自动化 Playwright 套件 | ❌ | 9 个单元测试 + 手工浏览器验证 |
| 真实模型验证 | ⚠️ | 仅 mock；真实模型需用户配置 |
| 升级演练/备份工具 | ⚠️ | 仅文档，未执行完整演练 |
| 两周 dogfooding | ❌ | 未开始 |

## 3. 已实现的关键流程

1. **启动**：`scripts/start-dcode.sh` → ZCode Server（3030）+ 静态 dcode UI。
2. **连接**：`connectViaWebSocket` → V4 hello/clientHello → 项目归属。
3. **会话**：sessions-index 列表；创建/切换/恢复；localStorage 记住上次会话。
4. **对话**：sendText → snapshot/delta → 时间线；流式文本；轮次耗时。
5. **工具**：toolCall 行 → 工具卡；成功/错误/参数/结果。
6. **审批**：pendingInteractions → 审批面板 → resolveInteraction → 工具继续执行。
7. **diff**：`output.display.kind=file_diff` → diff 视图（+/- 行）。
8. **模型**：provider/model 下拉；`switchModelConfig`。
9. **轨迹**：按行类型展示；搜索过滤。

## 4. 证据位置

- 截图：`artifacts/ux-baseline/`（gitignore）
  - `dcode-ui-shell.png`、`dcode-ui-connected.png`、`dcode-ui-tool-card.png`、`dcode-ui-diff.png`、`dcode-ui-standalone.png`、`dcode-ui-dark.png`
- 事件流：`artifacts/spikes/s1-connect.log`
- 研究：`docs/research/`
- 计划：`plans/`
- 经验：`experience/log.md`

## 5. 已知限制

1. **模型**：仅用本地 mock 验证机制；真实模型未验证（需 `provider_config.json` 配 Key）。
2. **Phase 2 未完成**：MCP/Skills/检查点/子 Agent 的可视化与操作。
3. **测试**：没有 Playwright E2E；9 个 Vitest 单元测试；UI 流程为手工浏览器验证。
4. **多会话**：列表/切换有，但重命名/归档/搜索未做。
5. **数据**：会话恢复依赖 ZCode 数据目录；无导出/导入 UI。
6. **Windows**：源码运行需绕过 cmake/VS；依赖安装包 runtime host。
7. **性能**：大 diff/长轨迹未做虚拟滚动。

## 6. 建议的下一步（按优先级）

1. **真实模型验证**：配置一个真实 Provider，跑一次完整任务，记录差异。
2. **Phase 2 收尾**：MCP 工具列表、Skills/Commands、检查点回滚、子 Agent 视图。
3. **自动化 E2E**：Playwright 覆盖连接/发送/工具/审批/diff/恢复。
4. **Phase 3 打磨**：虚拟滚动、Markdown/代码高亮、快捷键、布局记忆。
5. **Phase 4**：升级演练、备份/恢复工具、连续 dogfooding。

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
