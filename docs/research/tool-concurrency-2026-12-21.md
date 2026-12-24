# 工具并发调度调研（2026-12-21）

## 用户反馈

模型一次给出多个互不依赖的工具调用时，dcode 中多个 Bash 命令仍长时间串行等待，希望独立命令并行执行。

## 结论

这不是 dcode UI 把并行任务排队显示，而是 ZCode 核心调度事实的忠实投影：

- `ToolScheduler` 已支持 `parallelGroups` 与 `maxConcurrency`，组内使用 `Promise.all` 执行。
- `Read`、`Glob`、`Grep`、`WebSearch` 等只读工具默认可以并行。
- `Bash` 的静态 metadata 固定为 `concurrentSafe: false`，因此多个 Bash 即使互不依赖也会各自独立成组、串行执行。
- Bash 已有完整的动态只读判定与 `isBashInputConcurrencySafe` helper，spec 也明确“只有通过 readonly command validation 的命令才并发安全”，但 scheduler 没有消费这个动态结论。

## 证据链

| 环节 | 事实 | 位置 |
| --- | --- | --- |
| 模型调用 | 一个 model step 可以包含多个 tool call | `apps/zcode-cli/packages/core/src/runtime/methods/turn-tools.ts` |
| 调度输入 | scheduler 只读取 registry 的静态 metadata | `apps/zcode-cli/packages/core/src/runtime/methods/tools.ts` |
| 调度规则 | `concurrentSafe: false` 独立成组；安全工具同组 | `apps/zcode-cli/packages/core/src/tool/scheduler.ts` |
| Bash 声明 | 静态 `concurrentSafe: false` | `apps/zcode-cli/packages/core/src/tool/handlers/bash.ts` |
| Bash 动态能力 | 已有只读命令解析，返回 `readOnly/sideEffectScope` | `apps/zcode-cli/packages/core/src/tool/handlers/bash.ts` |
| 未接线 helper | `isBashInputConcurrencySafe` 只被测试引用 | `apps/zcode-cli/packages/core/src/tool/handlers/bash.ts` |
| 执行 | 组内 `Promise.all`，组间串行 | `apps/zcode-cli/packages/core/src/tool/executor/batch-runner.ts` |
| 事件 | 先为整批发 `ToolCallScheduled`，实际执行才发 `ToolCallStarted` | `apps/zcode-cli/packages/core/src/runtime/methods/tools.ts` |
| UI | 逐行渲染并统计真实阶段，没有单任务锁 | `workbench/apps/dcode-ui/src/app/ToolCall.tsx` |

## 安全边界

不能把 Bash 整体改成 `concurrentSafe: true`。Bash 可以写文件、改 Git 状态、修改会话 cwd、启动后台进程，且：

1. `PreToolUse` hook 可以把只读命令改写成有副作用的命令；
2. 项目权限规则可以把只读命令变成 ask，用户可能在确认窗修改输入；
3. CMD 与 POSIX/Git Bash 的语法不同，必须复用各自已有的只读判定；
4. 解析失败、重定向、命令替换、动态参数、写选项与目录变更必须 fail closed；
5. 写工具、审批中的工具与未知工具仍按原规则串行。

## 方案

采用“动态能力 + 保守准入”的最小核心补丁：

1. `ToolRuntimePermissionCapability` 增加可选 `concurrentSafe`，Bash 的动态只读能力显式返回 `true`。
2. `scheduleTools` 用实际输入、shell、cwd、workspace 与 mode 解析运行时能力。
3. 只有不存在匹配的 `PreToolUse` hook，且同一权限服务在项目规则下有效判定为 `allow` 时，才采用动态 `concurrentSafe`。
4. 目录变更与显式后台不进入动态并发；同组并行前台 Bash 禁用超时自动转后台，避免进程绕过组屏障。
5. 其他情况继续使用静态 metadata；Bash 仍保持串行。
6. 复用现有 `parallelGroups`、`maxConcurrency`、batch 事件与结果结算，不新增队列或第二份状态。

```mermaid
sequenceDiagram
    participant Model
    participant Runtime
    participant Scheduler
    participant Executor
    Model->>Runtime: 多个 tool calls
    Runtime->>Scheduler: 静态 metadata + 动态只读能力 + 权限准入
    Scheduler-->>Runtime: parallelGroups
    Runtime->>Executor: executeSchedule
    Executor->>Executor: 安全组 Promise.all
    Executor->>Executor: 写/审批/未知工具独立组串行
    Executor-->>Runtime: 按原调用顺序结算结果
```

## 补丁与升级边界

本轮需要修改 ZCode 核心，按 [ADR-010](../adr/ADR-010-safe-tool-concurrency.md) 执行：

- 补丁源文件放在 `workbench/patches/`，由 `sync-app.sh` 在构建前幂等应用。
- `verify-core-boundary.sh` 只放行补丁清单中且哈希完全匹配的文件；其他核心文件仍与参考快照逐文件校验。
- 升级演练在复制参考源码后应用同一补丁；上游上下文冲突时明确失败，不静默跳过。
- 回滚只需移除补丁应用步骤并重建，不涉及数据迁移。

## 验证计划

- 调度单测：安全 Bash 同组、写 Bash 独立组、`maxConcurrency=1` 保持串行。
- 运行时测试：两个安全 Bash 实际重叠执行；安全与写命令混合时写命令等待安全组结束。
- 安全回退：匹配 `PreToolUse` hook 或项目 ask 规则时恢复串行。
- Bash 权限测试：动态能力返回 `concurrentSafe`，CMD/POSIX 只读与写入边界保持现有行为。
- 构建与回归：核心类型检查/Lint/相关测试、UI 单测、smoke、核心边界自测与独立验收。

## 已知限制

- 动态并发只覆盖核心明确声明运行时 `concurrentSafe` 的工具；当前第一个受益者是只读 Bash。
- 有 `PreToolUse` hook 的会话保守串行，避免 hook 改写后的输入绕过调度安全证明。
- 目录变更与显式后台不进入动态并发；同组并行前台 Bash 禁用自动转后台。显式后台与既有自动后台继续独立于前台组生命周期。
- 并行度继续受现有 `toolConcurrency.maxConcurrency`（默认 10）限制，本轮不新增用户设置。
- 项目权限规则在调度后、执行前被外部修改的极端竞态仍由执行层现有权限与取消链处理；本轮不重写权限生命周期。
- 本轮不改变模型流式提前执行门；Bash 仍在模型 step 完成后进入正式并行调度。

## 实施与验证结果（2026-12-21）

- 核心补丁：15 个文件，包含运行时能力、scheduler、hook 匹配查询、前台组后台标记、spec 与测试。
- 新增回归：安全 Bash 同组、实际重叠执行、写 Bash 后置、目录变更、显式后台、自动后台禁用、PreToolUse hook、自定义 runner、项目 ask/deny、yolo 有效判定、权限读取失败、`maxConcurrency=1`。
- UI：70 文件 / 537 单测通过；生产构建通过；折叠摘要不再把多并发误写成单数“当前”。
- 核心：类型检查通过，Lint 0 error；CLI 全量类型检查 34/34 通过。
- 产品：smoke 500 轮 60fps；视觉 96 张通过；根 Lint 0 error；架构检查 0 violation。
- 补丁工程：重复应用安全；缺失补丁/清单 fail closed；核心边界自测 9/9；实际核心边界通过；无网络升级演练（含 UI/Desktop 复制、Server/CLI/UI 构建与 UI 单测）通过；doctor deep 19 OK / 1 WARN / 0 FAIL。
- 基线对照：未打补丁时 `bash-permission.test.ts` 与 `runtime-tool-loop.test.ts` 已有 6 个失败（legacy-shell、xargs grep、3 个 Windows cwd、1 个 rewind）；本补丁没有新增失败。
- 独立验收：全新验证者复跑 9 条标准与取消边界，`passed=true`；证据 `artifacts/phase25-safe-tool-concurrency/independent-verification.json`，Gate [phase-25-gate.md](../phase-25-gate.md)。
