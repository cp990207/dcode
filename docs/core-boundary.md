# 核心边界校验

> 目的：证明 **ZCode Agent 核心在工作副本中也没有被修改**，而不只是 `references/` 目录干净。
> 脚本：`scripts/verify-core-boundary.sh`；自测：`scripts/test-core-boundary.sh`。

## 1. 校验什么

以 `references/zcode/.dcode-manifest.sha256`（参考快照逐文件 SHA-256）为基准，在 `workbench/.work/zcode` 中逐个校验：

- 参考清单中的每个核心源文件必须存在且哈希一致；
- 工作副本 `.dcode-source.json` 的 commit 必须与 `references/LOCK.md` 中 `zcode` 行一致。

覆盖范围：ZCode 的 Agent、Server、Client、Services、协议、CLI、插件等全部源码文件（不含 `node_modules` 与构建产物）。

## 2. 允许的集成缝

我们的 UI 需要进入 ZCode 的 pnpm workspace，因此工作副本有且仅有两处预期差异：

| 文件 | 允许的差异 | 原因 |
| --- | --- | --- |
| `pnpm-workspace.yaml` | 仅新增 `  - apps/dcode-ui` / `  - apps/dcode-desktop` | 让 UI 与桌面壳作为 workspace 包参与构建 |
| `pnpm-lock.yaml` | 仅 `apps/dcode-ui` / `apps/dcode-desktop` 的依赖解析差异（脚本限制 diff ≤ 800 行，且必须包含对应 importer） | pnpm 为新增 workspace 包生成 lockfile 条目；桌面端引入 Electron/electron-builder |

此外，`apps/dcode-ui/`、`apps/dcode-desktop/` 是新增目录（不在参考清单中），不属于核心源码。

> 这两处差异是 ADR-002 “新 UI 壳 + `@zcode/client`” 的实现代价；它们不改变 ZCode 核心逻辑。

## 3. 命令

```bash
# 校验真实工作副本
bash scripts/verify-core-boundary.sh

# 校验脚本自身（临时夹具：一致/篡改/缺失/非法 workspace）
bash scripts/test-core-boundary.sh
```

预期输出（正常）：

```text
[source] 工作副本 commit a4b4445141eb 与 LOCK.md 一致
[allowed] pnpm-workspace.yaml：仅新增 apps/dcode-ui workspace
[allowed] pnpm-lock.yaml：dcode-ui / dcode-desktop 依赖解析（diff 285 行）
核心边界校验通过：工作副本核心源码与参考快照一致。
```

## 4. 失败处理

| 输出 | 含义 | 处理 |
| --- | --- | --- |
| `[modified] <path>` | 核心源文件被修改 | 从 `references/zcode` 恢复该文件，或确认是否有 ADR 授权的核心变更 |
| `[missing] <path>` | 核心源文件缺失 | 重建工作副本（见 `docs/runbook.md`） |
| `[mismatch] ... commit` | 工作副本与 LOCK 不一致 | 重新复制参考快照，或更新 LOCK（升级流程） |
| `pnpm-workspace.yaml` 额外差异 | 除 dcode-ui 行外被改动 | 恢复为参考版本 + 仅一行 dcode-ui |
| `pnpm-lock.yaml` diff 过大/无 importer | 依赖图出现非预期变化 | 停止提交，检查 `pnpm install` 输出与新依赖；当前上限 800 行是启发式保护 |

## 5. 限制

- 校验的是参考清单中的文件；工作副本中额外新增的核心目录文件不会被发现。升级/合并前仍应结合 `scripts/verify-references.sh` 与人工 diff。
- `pnpm-lock.yaml` 的“≤120 行”是启发式保护，不是完整依赖审计；新增核心依赖时必须人工复核。
- 参考快照首次由 `scripts/verify-references.sh` 生成 manifest；如果参考更新，manifest 也会更新，需重新跑本校验。

## 6. 何时运行

- 每次涉及核心/构建/升级的提交前；
- Phase Gate 回归；
- dogfooding 发现“疑似核心行为变化”时；
- 升级演练前后各一次。

## 7. 变更记录

- 2026-12-03：新增脚本与文档（P4-0.3）；实跑通过，lockfile 允许差异 58 行。
- 2026-12-03：Phase 9 增加 `apps/dcode-desktop` workspace；允许两个 app importer，lock 启发式上限 120 → 800 行。
