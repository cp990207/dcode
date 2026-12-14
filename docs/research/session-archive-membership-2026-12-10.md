# 会话归档与普通列表成员关系修复调研

- 日期：2026-12-10
- 用户反馈：归档会话后，会话同时出现在“已归档”和普通会话列表。
- 范围：dcode UI 与现有 ZCode 任务服务协议；不修改 ZCode Agent 核心。

## 结论

这是 dcode UI 的数据成员关系处理问题，不是归档 API 没有生效。

`archiveTask` 只更新 `tasks-index` 的 `archived` 标记；V4 `sessions-index` 的 `SessionSummary` 不携带归档标记，仍会从会话快照继续发布该会话。上游项目侧栏因此把 `tasks-index` 的 active/pinned/archived 分区作为列表成员关系来源，再用 `sessions-index` 补充实时活动详情。

dcode 修复前只在用户点击“已归档”后调用 `listArchivedTasks`，普通列表直接使用 `sessions-index`，没有用归档成员关系过滤；归档成功后的本地移除又会被后续 `sessions-index` 快照或增量重新加回。刷新页面后更明显，因为归档列表尚未加载，普通列表却已从索引恢复。

## 证据

- `workbench/apps/dcode-ui/src/app/App.tsx`：普通列表直接排序 `view.sessions`，仅按标题搜索。
- `workbench/apps/dcode-ui/src/app/useZCodeSession.ts`：归档后只从 `view.sessions` 移除一次；归档列表由 App 按需加载。
- `workbench/apps/dcode-ui/src/zcode/connection.ts`：客户端私有 `this.view.sessions` 未同步移除，`openSession` 构造新 view 时会重新带回已归档会话。
- `workbench/.work/zcode/packages/services/src/zcode-agent/zcodeTaskServiceAdapter.ts`：`archiveTask/unarchiveTask` 更新任务索引并广播 `task_archived/task_unarchived`。
- `workbench/.work/zcode/apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/sessions-index-projection.ts`：会话摘要没有 archived 字段。
- `workbench/.work/zcode/packages/ui/src/lib/taskListMembershipSets.ts`：上游明确从任务索引读取 archivedIds 等成员关系。

## 复现

在未修改实现、仅加入 E2E 断言后运行 `bash scripts/e2e-ux.sh`，日志在归档列表加载成功时失败：

```text
rpc:call zcode-task.archiveTask OK
rpc:call zcode-task.listArchivedTasks OK
FAIL：Error: 归档会话仍出现在普通列表：你好，UX E2E（1 条）
```

这说明归档 RPC 已成功，问题发生在普通列表的成员关系投影。

## 修复方案

1. 归档成员关系由 `useZCodeSession` 统一持有，连接成功、工作区切换和重连后主动读取。
2. 订阅现有 `workspace_task_list_changed` 事件，在归档、恢复、删除归档任务时刷新，避免依赖 sessions-index 是否补发移除帧。刷新前检查真实 project/agent transport 就绪，不能把构造参数 `workspacePath` 当作连接完成。
3. 普通会话列表按 archived session ID 排除；当前会话的占位行也必须遵守同一规则。归档/恢复同时同步客户端私有会话缓存，避免 `openSession` 或后续快照把旧成员关系带回。
4. 归档/恢复成功后将本地成员关系与任务服务结果对账，防止异步刷新竞态导致重复或遗漏。
5. 工作区切换时清空并重新加载归档成员关系，防止跨工作区串列表。

## 验收标准

- UI 单测：`pnpm --filter @dcode/ui test` 退出码 0。
- UI 构建：`bash scripts/build-dcode-ui.sh` 退出码 0。
- UX E2E：`bash scripts/e2e-ux.sh` 退出码 0，并覆盖归档后普通列表不包含该会话、刷新后仍不重复、恢复后回到普通列表。
- 主流程回归：`bash scripts/e2e-smoke.sh` 退出码 0。
- 核心边界：`bash scripts/verify-core-boundary.sh` 退出码 0。
- 独立验收：全新只读验证者复跑上述关键命令并返回 `passed=true`。

## 验证结果

- UI 单测：57 个文件 / 411 个测试通过。
- UI 构建：TypeScript 与 Vite production build 通过。
- UX E2E：归档后普通列表无重复、刷新后仍互斥、恢复后回到普通列表，全部通过。
- 主流程烟测：Phase 2 smoke 通过，500 轮基准 `fps=60`。
- Lint：0 error / 549 个既有 warning；本次改动文件定向检查无新增 warning。
- 核心边界：工作副本核心源码与参考快照一致。
- 独立验收：全新验证者复跑单测、类型检查、UX E2E（临时目录）、核心边界与 diff 反证检查，`passed=true`。

## 反证检查

- 空归档列表不能清空普通会话。
- 搜索会话时，归档会话不能通过当前会话占位行重新出现。
- 旧工作区或旧连接的归档读取结果不能覆盖新工作区。
- 归档事件与手动刷新并发时，最终列表仍满足互斥。

## v0.15.1 发布记录（2026-12-11）

- 版本：UI 与桌面 package 同步升级为 `0.15.1`，产品阶段为 `Phase 19.1 · 会话归档成员关系修复`。
- 产物：根目录 `release/` 重建 ZIP（207,127,848 bytes）、NSIS（163,071,740 bytes）、portable（211,324,548 bytes）与 win-unpacked；`release/manifest.json` 记录版本、文件大小与 SHA-256，已逐项复算通过。
- 构建追溯：打包内 `version.json` 为 `version=0.15.1`、`phase=Phase 19.1 · 会话归档成员关系修复`、`gitCommit=63d7e71`、`gitDirty=true`；来源为当前工作区，未创建新提交或 tag。
- UI 回归：57 文件 / 411 单测、production build、UX 归档/刷新/恢复、smoke 500 轮 `fps=60`、Provider、韧性、视觉 68 张、完整 typecheck、Lint（0 error / 549 既有 warning）与核心边界通过。
- 桌面验收：七项回归 **7/7** 通过；win-unpacked `total=3188ms`、portable `extraction=10701ms total=3509ms`，均 `connected=true`、`workspace-restart=persisted`。真实打包成品内完成发送、归档、刷新与恢复，普通/归档列表始终互斥，关于页显示 `v0.15.1 / Phase 19.1`；证据与截图见 `artifacts/release-0.15.1/`。
- 独立验收：全新验证者复跑版本、manifest SHA-256、ZIP/win-unpacked 版本、桌面七项、UI 411 单测、typecheck、Lint、核心边界与真实打包归档 E2E，10 条标准全部通过，`passed=true`；结果见 `artifacts/release-0.15.1/independent-verification.json`。
