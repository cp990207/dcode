# ADR-010：只读 Bash 的动态安全并发

- **状态**：接受（2026-12-21）
- **日期**：2026-12-21
- **决策者**：caope
- **前置决策**：[ADR-001](ADR-001-integration-architecture.md)、[ADR-002](ADR-002-ui-integration.md)、[ADR-009](ADR-009-tool-liveness.md)

## 背景

dcode 用户观察到多个互不依赖的 Bash 命令串行等待。调研确认 UI 没有串行化，根因是 ZCode 核心把 Bash 静态标记为 `concurrentSafe: false`。核心已有并行调度器、并行执行器、动态 Bash 只读判定与并发度配置，但动态结论没有接入 scheduler。

ADR-001/ADR-002 默认要求核心只读；本轮属于确实需要修改核心才能完成用户目标的情况，因此单独记录范围、集成方式与回滚方案。

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| UI 只改等待文案 | 改动小 | 不减少真实等待时间 | 拒绝 |
| Bash 整体标为并发安全 | 所有 Bash 都能并行 | 写命令、cwd、hook 改写与审批输入可能产生竞态 | 拒绝 |
| 让模型改走子 Agent | 不改核心 | 增加模型调用与上下文成本，不能保证命令并行 | 拒绝 |
| 动态只读能力接入现有 scheduler | 复用现有并发执行与事件；写入保守串行 | 需要一个小核心补丁与升级维护 | **采用** |

## 决策

1. **动态能力显式声明**：`ToolRuntimePermissionCapability` 增加可选 `concurrentSafe`；Bash 只有通过现有只读判定、且非显式后台、不含目录变更时才返回 `true`。
2. **调度前保守准入**：只有没有匹配的 `PreToolUse` hook，且权限服务使用同一项目规则有效判定为 `allow` 时，scheduler 才采用动态 `concurrentSafe`。
3. **fail closed**：CMD/POSIX 判定失败、复杂语法、写选项、重定向、命令替换、目录变更、显式后台、权限服务有效 ask/deny 或 hook 在场时，Bash 保持串行。
4. **复用唯一执行路径**：继续使用现有 `parallelGroups`、`maxConcurrency`、`executeSchedule` 与结果结算；不新增 UI 队列、Server API 或第二份工具状态。
5. **可审计补丁**：核心修改以 `workbench/patches/` 下的版本化补丁应用；构建与升级演练共用同一应用脚本，核心边界校验同时验证补丁后哈希。

## 范围

### 修改

- `core/src/tool/types.ts`：运行时能力增加 `concurrentSafe`。
- `core/src/tool/handlers/bash.ts`：动态只读能力返回并发安全。
- `core/src/runtime/methods/tools.ts`：解析动态能力、hook 与权限准入后生成调度依赖。
- `core/src/tool/executor/permission-rules-persistence.ts`：规则读取 helper 收窄为可复用的 session/session-store 接口。
- `core/src/tool/executor/call-runner.ts`：把并行前台组的禁用自动后台标记传入工具上下文。
- `core/src/hooks/types.ts`、`core/src/hooks/runner.ts`：提供只读的匹配 hook 查询，供调度保守回退。
- 对应核心 spec 与回归测试。
- dcode 构建、升级演练与核心边界脚本。

### 不修改

- V4 schema、Server API、桌面生命周期、UI 信息架构。
- Bash 权限判定、shell 解析与只读白名单；仅增加并行前台组的自动后台开关。
- `references/` 参考快照。

## 后果

### 正面

- 截图中的独立 `git status`、磁盘占用、ignore 检查等只读 Bash 可同组并发。
- 写命令、审批、hook 改写与未知命令仍保守串行。
- 并行度沿用现有配置，默认上限 10。
- 升级时补丁冲突会显式失败，避免悄悄丢失能力或覆盖上游新实现。

### 负面/限制

- 核心补丁需要在上游升级时重新验证上下文与哈希。
- 有 `PreToolUse` hook 的会话不会获得 Bash 动态并发，安全优先于速度。
- 同组并行前台的 Bash 禁用超时自动转后台；单调用与串行调用保留原后台策略。显式后台与既有自动后台继续独立于前台组生命周期，不承诺与后续前台组零重叠。
- 项目权限规则在调度后、执行前被外部修改的极端竞态仍由执行层现有权限与取消链处理；本轮不重写权限生命周期。

## 回滚

1. 从 `workbench/patches/` 移除对应补丁与哈希清单条目。
2. 重建工作副本或反向应用补丁。
3. 重新构建 Server/Agent 与桌面包。

无数据迁移、会话格式或协议变化；旧会话继续可读。

## 验证

- 安全前台 Bash 实际重叠执行，写前台 Bash 不与安全前台组重叠。
- hook、权限服务有效 ask/deny、目录变更、显式后台、CMD 只读与复杂命令回退到串行。
- 同组并行前台 Bash 禁用自动转后台；单调用保留原后台策略。
- 现有 `maxConcurrency` 限制仍生效。
- 核心类型检查、Lint、相关测试、UI 单测、smoke、核心边界自测通过。
- 独立验证者复跑验收并返回 JSON 判定。

失败信号：把非只读 Bash 放进并行组、hook 改写后仍按原安全分组执行、补丁未应用却通过核心边界校验。

## 4.2.0 复核补充（2026-12-25，ADR-015）

- ZCode 内核升级至 `82a618d43999`（4.2.0）时，补丁上下文按 4.2.0 原文件重新生成（语义增删行与 4.0 补丁逐行一致，零行号偏移），并更新 `workbench/patches/core-patches.sha256` 精确哈希。
- 4.2.0 中 Bash 静态 `metadata.concurrentSafe` 仍为 `false`，流式提前执行器 `streaming-tool-coordinator.ts` 的 `shouldExecuteToolDuringStream` 要求静态 `metadata.readOnly && metadata.concurrentSafe`，不会绕过 `scheduleTools` 的权限/hook 准入并行 Bash。
- 修复 `test-safe-tool-concurrency.sh` 筛选正则漏掉 `falls back to serial Bash scheduling when permission rules cannot be loaded`（权限规则读取失败回退串行 fail-closed）的问题，并支持 `--work DIR` 供候选演练直接验证。
- 回滚方案不变：移除补丁与清单条目、重建工作副本与运行时。
