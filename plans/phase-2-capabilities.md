# Phase 2：能力暴露与对齐 — 执行计划

> 状态：**✅ 完成（2026-12-02，Gate G2 通过，tag `phase-2-done`）**
> 分支：`main`（Phase 2 增量逐个提交；tag `p2-start` … `p2-feature-complete`、`phase-2-done`）
> 目标：ZCode 已有能力在新 UI 中“能用、看得见”；不重新实现引擎，不修改 ZCode Agent 核心。
> Gate G2：日常任务 80% 场景可由新 UI 完成；关键能力有回归用例；核心零修改。

## 0. 起点基线（已完成）

| 能力 | 状态 | 证据 |
| --- | --- | --- |
| 连接 / 会话 / 流式回复 | ✅ | `docs/status-report.md` |
| 工具卡 / 审批 / diff | ✅ | 真实 Read → Edit 闭环 |
| 会话列表 / 切换 / 刷新恢复 | ✅ | sessions-index |
| 模型列表 / 切换 | ✅ | `modelSelectionService` + `switchModelConfig` |
| token / 上下文用量 | ✅ | 状态栏 |
| 计划面板 | ✅ | `snapshot.plan` |
| 单进程托管 / 启动脚本 | ✅ | `scripts/start-dcode.sh` |

验证命令：

```bash
cd workbench/.work/zcode && pnpm --filter @dcode/ui test   # 21 passed
bash scripts/verify-references.sh                          # 参考源码未被修改
```

## 1. 工作项与状态

| 编号 | 能力 | 状态 | 已完成 | 剩余 | 验收标准 |
| --- | --- | --- | --- | --- | --- |
| P2-0 | 真实模型验证 | ✅ 完成 | DeepSeek `deepseek-v4-pro`：读取任务、写入+审批任务、UI 展示 | — | 真实模型完成一次工具调用任务并留证据 |
| P2-1 | 模型 / Provider 配置 | ✅ 完成 | 设置页：模板列表、创建 Provider（Key + 可选 BaseURL）、更新 Key/BaseURL、错误提示、保存后刷新模型 | 任意自建模型清单仍走配置文件 | 不改文件即可配置并切换；错误可读 |
| P2-2 | 会话管理 | ✅ 完成 | 列表、切换、恢复、重命名、归档、恢复归档、搜索 | — | 三个操作可用且有回归用例 |
| P2-3 | 上下文与用量 | ✅ 完成 | token/上下文条；上下文面板（缓存、组成占比、累计）；compact timelineMarker（前/后 token、释放量） | 阈值依赖核心返回（常为 null，已如实展示） | 长会话能看到压缩/占用详情 |
| P2-4 | 计划模式 | ✅ 展示 | 计划项、状态、进度 | 可选：与执行步骤关联 | 计划变化实时可见 |
| P2-5 | MCP / 工具可见性 | ✅ 完成 | MCP 服务器状态、连接数、工具数、失败原因；实际调用的 MCP 工具名、次数、成功率与最后状态可追溯 | 核心未暴露完整工具清单（已记录） | 能看到 MCP server 与工具并调用 |
| P2-6 | Skills / Commands | ✅ 完成 | 列表、启用状态、来源、描述；命令可填入输入框 | 单个命令执行回归（site-* 需账号） | 至少一个 Skill/Command 可用 |
| P2-7 | 检查点 / 回滚 | ✅ 完成 | 预览（safe/unsafe/ignored）+ 冲突禁用 + 显式确认；真实写入后回滚删除验证 | 批量历史回滚（可选） | 能查看并恢复检查点（若核心支持） |
| P2-8 | 子 Agent / 并行任务 | ✅ 完成 | `subagent` 行只读卡片（类型/状态/摘要/耗时/后台/子会话）+ 状态栏投影统计；真实 Explore 子 Agent 验证 | 子会话下钻（可选） | 子 Agent 行可读、可追踪 |

状态图例：✅ 完成 / 🟡 部分 / ❌ 未开始。

## 2. 执行顺序（按日常使用价值）

1. **P2-0 真实模型验收** ✅：DeepSeek `deepseek-v4-pro` 已完成读取与写入+审批任务，证据在 `artifacts/real-model/`。
2. **P2-5 MCP 可见性** ✅：服务器状态/工具数/失败原因 + 实际调用工具名/次数/状态；真实 documents MCP 调用验证。
3. **P2-2 会话管理** ✅：重命名、归档、恢复、搜索已完成，并有 4 个单测 + 浏览器闭环验证。
4. **P2-6 Skills / Commands** ✅：15 个 Skills、8 个 Commands 可见；命令“填入”到输入框。
5. **P2-7 检查点** ✅：预览 → 冲突检查 → 显式确认；真实写入后回滚并校验文件删除。
6. **P2-8 子 Agent** ✅：只读卡片 + 状态栏统计；真实 Explore 子 Agent 验证。
7. **P2-3 上下文详情** ✅：用量面板 + compact 标记；真实 `/compact` 验证。
8. **P2-1 Provider UI** ✅：模板 + Key + BaseURL；隔离实例创建/更新验证。

每项顺序可按验收反馈调整；未开始项不阻塞已可用能力。

## 3. 真实模型配置（已实机验证）

> 决策记录：[ADR-003](../docs/adr/ADR-003-first-real-provider.md) — 首个真实 Provider 使用 DeepSeek 官方 API，默认模型 `deepseek-v4-pro`。

ZCode 内置 Provider 模板已包含常见供应商的 API 协议、baseURL 与模型清单。使用模板时，个人配置只需 **providerId + templateId + API Key**；模型列表与能力元数据自动继承。

示例（`$ZCODE_DATA_BASE_DIR/.zcode/v2/provider_config.json`，默认 `workbench/.work/zcode-data`）：

```json
{
  "schemaVersion": 1,
  "config": {
    "providerOrder": ["deepseek"],
    "providerConfigRules": {
      "providerRules": [
        {
          "providerId": "deepseek",
          "providerName": "DeepSeek",
          "templateId": "deepseek",
          "enabled": true,
          "config": {
            "group": "standard-personal",
            "access": { "type": "api-key", "apiKey": "<YOUR_API_KEY>" },
            "visibility": "visible"
          }
        }
      ]
    },
    "modelConfigRules": {
      "providerModelRules": [],
      "manualProviderModelRules": []
    },
    "defaultModelSelection": {
      "providerId": "deepseek",
      "modelId": "deepseek-v4-pro"
    }
  }
}
```

步骤：

```bash
# 1) 停止 dcode（Ctrl+C 或停止 scripts/start-dcode.sh 的进程）
# 2) 编辑 provider_config.json，替换 <YOUR_API_KEY>
# 3) 重新启动
bash scripts/start-dcode.sh
# 4) 模型下拉选择 DeepSeek 模型，发送一条需要工具调用的消息
```

约束：

- Key 只存在于 gitignored 的 `workbench/.work/zcode-data/`，禁止提交。
- 修改 Provider 配置后必须重启 Server，Registry 才会刷新。
- 已验证（2026-12-02）：`deepseek-v4-pro` 完成两次真实任务（读取；写入 + 审批 + 读回），UI 正常展示工具卡与用量；证据见 `artifacts/real-model/`。

详细证据：`docs/research/provider-config-verification.md`。

## 4. 每项完成定义（DoD）

一项能力只有同时满足以下条件才标记 ✅：

1. 代码在 `workbench/`，未修改 ZCode 核心；
2. 有单元/组件测试或可重复的集成脚本；
3. 有一条手工验收路径（或 Playwright 用例）；
4. `progress/status.md` 与 `docs/status-report.md` 更新；
5. 独立 commit，提交信息为 `feat(scope): ...`；
6. 证据（日志/截图/命令输出）可定位。

## 5. Gate G2 检查清单

- [x] P2-0 真实模型完成一次完整任务（含工具调用与审批）。
- [x] P2-5 MCP 工具可见、可调用、结果可追溯（实际调用工具名来自 toolCall 行；完整清单接口未暴露）。
- [x] P2-2 会话重命名/归档/搜索可用。
- [x] P2-6 至少一个 Skill 或 Command 可用。
- [x] P2-7 文件回滚完成预览 + 确认 + 真实回滚验证。
- [x] P2-8 子 Agent 行可读（真实 Explore 子 Agent 验证）。
- [x] P2-1 Provider 设置页可用（模板 + Key + BaseURL，隔离实例验证）。
- [x] P2-3 上下文用量/压缩标记可用（真实 `/compact` 验证）。
- [x] 关键路径回归用例可重复执行：`bash scripts/e2e-smoke.sh`（mock LLM + 隔离 Server + Edge）连续 PASS。
- [x] `scripts/verify-references.sh` 通过（提交前复核）。
- [x] 更新状态报告并合并 `main`，tag `phase-2-done`。

## 6. 风险

| 风险 | 应对 |
| --- | --- |
| Provider 鉴权/协议差异 | 先用模板配置；失败时记录请求错误，再做适配 |
| MCP/Skills 协议未暴露 | 先只读探测 RPC，确认能力后再写 UI；不猜字段 |
| 检查点核心不支持 | 记录结论，降级为“不可用”，不伪造 UI |
| 范围膨胀 | 按本表顺序，单项独立提交；Gate 前不插入新 Must |

## 7. P2-7 / P2-8 协议探测记录（2026-12-02）
### 检查点 / 文件回滚（P2-7）

- `turnHeader.actions.canRewindFiles` 表示该轮可回滚文件；
- V4 命令 `applyFileRewind { target: { rowId, entityId } }` 存在，属于需要 `baseRevision` 的 CAS 命令；
- 存在预览通道 `v4/conversation/fileRewindPreview`，返回 safe/unsafe/ignored 文件；
- 结论：**核心支持**。UI 必须先预览、展示将恢复/冲突文件，再让用户确认；属于破坏性操作，不能一键静默执行。

### 子 Agent / 并行任务（P2-8）

- V4 有 `subagent` row：`subagentType`、`status`、`summaryText`、`childSessionId`；
- snapshot 有 `subagents` 投影：`running`、`ended`、`endedTotal`、`childSessionIds`；
- 客户端已暴露 `subagentsService`；
- 结论：**数据链路存在**，当前 ChatView 未渲染 `subagent` 行。下一步先做只读卡片，再考虑下钻子会话。

两项均已给出结论并落地：P2-7 通过真实回滚验证；P2-8 通过真实 Explore 子 Agent 验证。P2-7 的预览与命令都必须携带快照 `revision`/`logEpoch`，因此 UI 投影已补记这两个水位（见 EXP-0016）。P2-5 补齐时确认：核心不提供 MCP 工具清单接口，UI 只展示实际发生过的调用（见 EXP-0018）。
