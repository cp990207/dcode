# Phase 25 Gate：安全工具并发

- **状态**：通过（`passed=true`）
- **日期**：2026-12-21
- **分支**：`phase/25-safe-tool-concurrency`
- **计划**：[phase-25-safe-tool-concurrency.md](../plans/phase-25-safe-tool-concurrency.md)
- **调研**：[tool-concurrency-2026-12-21.md](../docs/research/tool-concurrency-2026-12-21.md)
- **决策**：[ADR-010](../docs/adr/ADR-010-safe-tool-concurrency.md)
- **独立证据**：`artifacts/phase25-safe-tool-concurrency/independent-verification.json`

## 验收标准

| # | 命令 / 检查 | 结果 |
| --- | --- | --- |
| 1 | `git diff --check` | exit 0 |
| 2 | `bash workbench/scripts/apply-core-patches.sh` | exit 0；补丁已应用，15 个文件哈希匹配 |
| 3 | `bash scripts/test-core-boundary.sh` | 9/9 PASS，含补丁未应用、哈希不符、清单缺失反证 |
| 4 | `bash scripts/verify-core-boundary.sh` | exit 0；15 个补丁文件精确哈希匹配 |
| 5 | 核心运行时聚焦回归（调度、并发、目录、后台、权限） | 18 passed |
| 6 | Bash 动态能力回归 | 1 passed |
| 7 | Hook runner 生命周期与匹配查询 | 12 passed |
| 8 | `pnpm --filter @dcode/ui test` | 70 files / 537 tests passed |
| 9 | 反证检查 | `cd`、`cd && ls`、显式后台不并行；同组前台禁用自动后台；单调用保留；写 Bash 串行；测试未削弱 |

## 补充验证

- CLI 全量类型检查：`turbo run typecheck --force`，34/34 通过。
- 核心 Lint：0 error；根 Lint：0 error（549 个既有 warning）。
- 架构检查：0 violation。
- UI 生产构建：通过。
- 跨进程 smoke：500 轮 60fps，通过。
- 视觉回归：96 张通过。
- 无网络升级演练：参考源码复制、补丁应用、UI/Desktop 复制、Server/CLI/UI 构建与 UI 单测全部通过。
- `doctor.sh --deep`：19 OK / 1 WARN（未提交改动）/ 0 FAIL。
- 取消边界：额外 11 个 runtime 取消相关单测通过。

## 独立验收

全新验证者亲自复跑上述命令，并额外执行取消边界与前后 `git status --short` 一致性检查：

```json
{
  "passed": true,
  "reason": "全部 9 条验收标准通过：15 个核心补丁文件哈希匹配，指定测试计数全部符合预期，反证用例存在，未发现测试断言被削弱，且前后 git status 完全一致。"
}
```

验证者风险记录：

- 测试环境 Node 为 24.23.0，上游引擎声明为 24.14.0；所有指定测试仍通过。
- 未执行真实进程级取消 E2E，取消边界由 11 个 runtime 单测覆盖。

## 已知基线

未打补丁的参考源码在相关核心测试文件上已有 6 个失败：legacy-shell、xargs grep、3 个 Windows cwd 路径、1 个 rewind 路径。CLI 全量 lint 另有 3 个未触碰文件的既有 max-lines error。本补丁没有新增失败。

## 边界与发布

- 未修改 V4 schema、Server API、桌面生命周期或 `references/`。
- 产品版本保持 `0.18.1`；本轮未重建或发布正式桌面包。
- 回滚：移除补丁与哈希清单条目，重建工作副本并重新构建 Server/Agent。
