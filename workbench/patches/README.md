# ZCode 核心补丁

本目录保存经 ADR 批准、由 dcode 构建流程应用的 ZCode 核心补丁。`references/` 仍保持只读。

- `*.patch`：相对 `references/zcode` 根目录的统一 diff。
- `core-patches.sha256`：补丁应用后每个受影响文件的 SHA-256，用于核心边界校验。
- 应用脚本：`workbench/scripts/apply-core-patches.sh`，支持 `--work DIR`，重复执行安全。
- 构建与升级演练必须先应用补丁；上下文冲突或哈希不符时明确失败，不静默跳过。
- 缺失清单、有补丁但清单为空、清单非空但补丁缺失均 fail closed；边界校验无条件验证每个补丁后哈希。

当前补丁：

| 补丁 | ADR | 目的 |
| --- | --- | --- |
| `zcode-safe-tool-concurrency.patch` | [ADR-010](../../docs/adr/ADR-010-safe-tool-concurrency.md) | 只读 Bash 动态安全并发 |

新增补丁时同步更新哈希清单、`scripts/verify-core-boundary.sh` 的自测与升级演练。
