# 升级手册（Upgrade Runbook）

> 适用对象：在本机维护 dcode 的开发者 / 运维者。
> 目标：把 ZCode 参考版本升级这件高风险操作，变成一套可预演、可回滚、可追溯的流程。
> 配套脚本：`scripts/rehearse-upgrade.sh`（无网络流水线演练）。
> 日常启动/备份/排障见 [runbook.md](runbook.md)。

## 1. 当前锁定版本与 LOCK.md 的作用

dcode 不直接跟随上游 `main` 漂移，而是锁定一份参考源码快照：

| 项目 | 当前值 |
| --- | --- |
| ZCode 参考目录 | `references/zcode` |
| 上游仓库 / 分支 | `zai-org/ZCode` / `main` |
| 锁定 commit | `82a618d43999`（ZCode 4.2.0；完整 SHA 见 `references/zcode/.dcode-source.json`） |
| 获取方式 | codeload tarball 快照 |
| 锁定记录 | `references/LOCK.md` |

`references/LOCK.md` 是“现在跑的是哪一版上游”的唯一权威记录：

- 由 `scripts/update-references.sh` 自动生成，**不要手工编辑**。
- 记录每个参考仓库的目录、用途、仓库、分支、commit、获取方式与时间。
- `workbench/.work/zcode/.dcode-source.json` 与 LOCK 中的 zcode commit 必须一致；
  `scripts/doctor.sh --deep` 与 `scripts/verify-core-boundary.sh` 会校验这一点。
- 升级 = 更新 LOCK + 重建工作副本 + 回归；回滚 = 恢复旧 LOCK / 旧工作副本 / 旧数据。

查看当前锁定状态：

```bash
sed -n '1,40p' references/LOCK.md
cat workbench/.work/zcode/.dcode-source.json
git log -1 --oneline
```

## 2. 升级前检查（必须全部通过）

### 2.1 工作区干净、分支明确

```bash
git status --porcelain          # 期望：无输出
git rev-parse --abbrev-ref HEAD # 记录分支
git log -1 --oneline            # 记录当前提交
```

有未提交改动时先提交或 stash；不要带着脏工作区升级，否则回滚时无法区分
“升级引入的问题”和“本地未提交改动”。

### 2.2 环境体检

```bash
bash scripts/doctor.sh --deep
```

期望全部 `OK`、0 `FAIL`（`WARN` 至少要有明确解释）。`--deep` 会额外校验
工作副本核心边界，约 30 秒。

### 2.3 停止服务并备份数据

先停止 dcode（`scripts/start-dcode.sh` 启动的 Server），确认端口不再监听，再备份：

```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "artifacts/upgrade/$TS/backup"

# 数据目录（会话、Provider 配置、凭据引用等）
tar -C workbench/.work -czf "artifacts/upgrade/$TS/backup/zcode-data.tgz" zcode-data

# 校验备份可读
tar -tzf "artifacts/upgrade/$TS/backup/zcode-data.tgz" >/dev/null && echo "backup ok"
```

注意：

- 运行中直接复制 SQLite / 会话数据可能得到不一致快照，**必须先停服务**。
- 备份包含 `provider_config.json`，里面可能有 API Key；`artifacts/` 已 gitignore，
  但仍不要把备份内容贴到文档、Issue 或聊天记录里。
- 数据目录默认是 `workbench/.work/zcode-data`；若用 `DCODE_DATA_DIR` 自定义，
  备份对应目录。

### 2.4 记录升级前证据

```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)   # 若 2.3 已生成，复用同一个 TS
mkdir -p "artifacts/upgrade/$TS"

cp references/LOCK.md "artifacts/upgrade/$TS/LOCK.before.md"
sha256sum references/LOCK.md >"artifacts/upgrade/$TS/LOCK.before.sha256"
cp workbench/.work/zcode/.dcode-source.json "artifacts/upgrade/$TS/core-source.before.json"
cp workbench/.work/zcode/apps/dcode-ui/dist/version.json "artifacts/upgrade/$TS/version.before.json"
bash scripts/doctor.sh --json >"artifacts/upgrade/$TS/doctor.before.json" 2>&1 || true

cp references/zcode/pnpm-lock.yaml "artifacts/upgrade/$TS/pnpm-lock.reference.before.yaml"
git rev-parse HEAD >"artifacts/upgrade/$TS/repo-head.before.txt"
git status --porcelain >"artifacts/upgrade/$TS/git-status.before.txt"
```

如果 `version.json` 还不存在（首次构建），跳过该项并在 manifest 里注明。

### 2.5 保留旧工作副本（回滚的底线）

升级绝不复用、覆盖旧工作副本。先改名保留：

```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)
mv workbench/.work/zcode "workbench/.work/zcode.prev-$TS"
```

旧目录里已有可运行的 `node_modules`、server/CLI/UI 构建产物，是回滚时最快的路径。
确认新副本稳定前不要删除它。

## 3. 更新参考源码

> 只有确认要升级上游版本时才执行本节。无网络演练（第 5 节脚本）不会更新参考。

```bash
bash scripts/update-references.sh zcode
```

- 脚本会按 `references/LOCK.md` 的规则重新抓取，并**全量重建 LOCK**（即使只更新 zcode）。
- 本机到 github.com 的大 pack 传输不稳定，大仓库使用 codeload tarball 快照；
  失败时按 `experience/log.md` 的 EXP-0001 / EXP-0005 / EXP-0007 处理（重试、检查代理、
  不要用无超时的 `git clone`/`git ls-remote` 长时间挂起）。
- 更新后检查差异：

```bash
git diff -- references/LOCK.md
cat references/zcode/.dcode-source.json
bash scripts/verify-references.sh
```

把 `LOCK.md` 的差异复制到 `artifacts/upgrade/<ts>/LOCK.diff`，并记录新旧 commit。
若新 commit 与预期不符，停止升级，按第 9 节回滚 LOCK。

## 4. 重建干净工作副本

### 4.1 推荐：先用演练脚本生成候选

```bash
# 跨版本首次升级（新参考锁尚未写入 workbench/lockfile，或新 tarball 未进本地 pnpm store）：
# 联网按当前参考锁为底解析并保存 workbench/lockfile/，安装用 --prefer-offline 预热 store。
bash scripts/rehearse-upgrade.sh --online

# 已保存锁文件且 store 已预热后的日常/复验演练（默认完全离线，不修改 git 跟踪文件）：
bash scripts/rehearse-upgrade.sh --skip-e2e   # 先跑快速流水线
bash scripts/rehearse-upgrade.sh             # 再跑含 e2e 的完整流水线
```

候选目录为 `workbench/.work/upgrade-<UTC>/candidate`，不会触碰
`workbench/.work/zcode`。脚本会自动完成：复制参考、应用核心补丁、复制 UI/Desktop、
注册 workspace、对齐并准备 `pnpm-lock.yaml`、安装、构建、单测、冒烟、manifest。

**候选验证通过后的安全切换（保留可秒级回滚的旧副本）**：

```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)
mv workbench/.work/zcode "workbench/.work/zcode.prev-$TS"
mv workbench/.work/upgrade-<UTC>/candidate workbench/.work/zcode
bash workbench/scripts/sync-app.sh                 # 同步源码并确认锁文件与 workbench/lockfile 一致
bash scripts/verify-core-boundary.sh               # 校验补丁精确哈希与核心边界
bash scripts/test-safe-tool-concurrency.sh         # ADR-010 核心并发回归
bash scripts/doctor.sh --deep                      # 环境体检
bash scripts/build-desktop.sh dir                  # 重建 Server/CLI/插件运行时与 win-unpacked（DCODE_SKIP_PUBLISH=1 可选）
```

切换后候选若存在绝对路径 junction 异常，`sync-app.sh` + 一次 frozen install / 重新构建即可恢复；确认稳定前不要删除 `zcode.prev-<TS>`。

### 4.2 手工重建（脚本不可用时）

```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)
DEST="workbench/.work/zcode"          # 旧副本已在 2.5 改名为 zcode.prev-$TS
mkdir -p "$DEST"

# 复制参考快照，排除依赖与缓存生成物（注意：不要排除 packages/desktop/build，它是安装包图标/资产源码！）
(cd references/zcode && tar -cf - \
  --exclude=node_modules --exclude=bundled-agents \
  --exclude=coverage --exclude=.turbo --exclude=.cache --exclude=.git \
  --exclude='*.tsbuildinfo' \
  . ) | (cd "$DEST" && tar -xf -)

# 同步 dcode UI，并注册到 pnpm workspace
bash workbench/scripts/sync-app.sh
```

`sync-app.sh` 会：

- 把 `workbench/apps/dcode-ui` 复制到 `<工作副本>/apps/dcode-ui`（先删旧 `src`/`dist`）；
- 在 `pnpm-workspace.yaml` 的 `packages:` 下补 `  - apps/dcode-ui`（已存在则跳过）。

手工重建时必须保证 `apps/dcode-ui`、`apps/dcode-desktop` 已注册进 `pnpm-workspace.yaml`
（`sync-app.sh` 会自动处理），并用统一锁文件脚本对齐 `pnpm-lock.yaml`：

```bash
node scripts/core-lockfile.mjs prepare --work workbench/.work/zcode
```

规则（ADR-015）：
- 锁文件基线保存在版本管理的 `workbench/lockfile/pnpm-lock.yaml` 与 `manifest.json`；
- 只有当**参考 `pnpm-lock.yaml` 哈希**与 **dcode 相关 `package.json` / `.npmrc` 哈希**都与 manifest 匹配时，
  才离线复用保存的锁文件；
- 跨版本升级时**绝不复制旧工作副本的 `pnpm-lock.yaml`**，一律以当前参考锁文件为底执行
  `pnpm install --lockfile-only` 合并 dcode importer 后更新 `workbench/lockfile/`。
- 锁文件复用后再执行 `node scripts/workspace-install.mjs ensure --work workbench/.work/zcode`
  （lockfile/manifest 与 `node_modules` 状态未变时自动跳过重复的 `pnpm install` 解析）。

不要把 lockfile 手工拼改；`references/zcode/pnpm-lock.yaml` 保持只读。

## 5. 安装与构建

```bash
source .tools/activate.sh
cd workbench/.work/zcode

# 1) 安装（CI 语义，杜绝隐式更新 lockfile）
HUSKY=0 pnpm install --frozen-lockfile

# 2) Server（不要用 pnpm dev:web：Windows 上会触发 cmake/VS 构建）
(cd packages/server && pnpm exec tsup)

# 3) CLI（Windows 必须构建，避免回退到 tsx shim）
pnpm --filter "@zcode/cli..." build

# 4) UI（回到仓库根目录）
cd ../../..
bash scripts/build-dcode-ui.sh
```

Windows 注意事项（详见 EXP-0009）：

- `pnpm dev:web` / `dev:desktop` 会先构建 CUA 的 Windows runtime host，需要
  `cmake` + Visual Studio 17 2022；dcode 不使用这些 dev 脚本。
- 源码运行 Agent 时，若 CLI dist 不存在，命令解析会回退到 `node_modules/.bin/tsx`
  （shell 脚本而非 Win32 exe），runtime host 报 `ERROR_BAD_EXE_FORMAT`。
  因此 **先构建 CLI**。
- runtime host 复用已安装 ZCode 的二进制即可，不需要自行编译：

```bash
export ZCODE_RUNTIME_HOST_PATH="D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe"
```

构建完成后验证关键产物：

```bash
test -f workbench/.work/zcode/packages/server/dist/entry-http.js && echo "server ok"
ls workbench/.work/zcode/apps/zcode-cli/packages/cli/dist/zcode.cjs
node -p 'require("./workbench/.work/zcode/apps/dcode-ui/dist/version.json")'
```

`dist/version.json` 由 `build-dcode-ui.sh` 写入，字段包括：
`app`、`version`、`gitCommit`、`gitBranch`、`gitDirty`、`builtAt`、
`coreVersion`、`coreCommit`、`coreSource`、`nodeVersion`。设置页“关于”和
`healthcheck.sh` 都用它追溯“现在跑的是什么”。

## 6. 回归

### 6.1 自动化回归

```bash
# 单测（在目标工作副本内）
cd workbench/.work/zcode
pnpm --filter @dcode/ui test
cd ../../..

# 跨进程冒烟：默认 mock LLM 18000 + 隔离 Server 18030
bash scripts/e2e-smoke.sh

# 视觉基线：隔离 Server 18031 + 24 张截图 SHA-256 对比
bash scripts/e2e-visual.sh

# 核心边界与脚本自测
bash scripts/verify-core-boundary.sh
bash scripts/test-core-boundary.sh

# 环境与边界（deep 会再跑一次核心边界）
bash scripts/doctor.sh --deep

# 运行中健康检查（需先启动 dcode）
bash scripts/healthcheck.sh
```

`e2e-smoke.mjs` 支持以下环境变量，便于对候选工作副本做隔离演练；**未设置时行为与原来完全一致**：

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `DCODE_WC` | `workbench/.work/zcode` | 被测工作副本 |
| `DCODE_E2E_DIR` | `workbench/.work/e2e/run-<ts>` | 隔离数据/workspace 目录 |
| `DCODE_ARTIFACT_DIR` | `artifacts/e2e` | 截图与日志目录 |
| `DCODE_MOCK_PORT` | `18000` | mock LLM 端口 |
| `DCODE_SERVER_PORT` | `18030` | 隔离 Server 端口 |

候选演练示例：

```bash
DCODE_WC="D:/开发工具/dcode/workbench/.work/upgrade-<ts>/candidate" \
DCODE_E2E_DIR="D:/开发工具/dcode/workbench/.work/upgrade-<ts>/candidate/.e2e" \
DCODE_ARTIFACT_DIR="D:/开发工具/dcode/artifacts/upgrade/<ts>/e2e" \
DCODE_MOCK_PORT=18100 DCODE_SERVER_PORT=18130 \
node scripts/e2e-smoke.mjs
```

视觉基线说明：

- `docs/visual-baseline.json` 的 SHA-256 与机器、浏览器、字体相关；
- 升级后出现差异，先人工看 `artifacts/visual/` 截图，确认是“预期视觉变化”还是回归；
- **只有确认是有意变更**才运行 `bash scripts/e2e-visual.sh --update`，并把基线变更一起评审。

### 6.2 手工检查清单

启动 `bash scripts/start-dcode.sh`，打开 <http://127.0.0.1:3030>，逐项确认：

- [ ] 连接状态变为“已连接”，无控制台报错；
- [ ] 发送一条消息，流式回复正常；Mock 或真实 Provider 均可；
- [ ] 工具卡（Read/Write）、审批弹窗、diff 视图正常；
- [ ] 会话列表可切换、重命名、归档/恢复；
- [ ] 刷新页面后恢复上次会话与历史消息；
- [ ] 设置页“关于”显示的版本 / core commit 与 `dist/version.json` 一致；
- [ ] Provider 设置页模型列表正常，**页面不回显 API Key**；
- [ ] 上下文面板、计划面板、命令面板（`Ctrl+K`）可用；
- [ ] 断线重连（如已实现）能从“重连中”恢复“已连接”；
- [ ] `bash scripts/healthcheck.sh` 全部通过；
- [ ] 备份文件存在且可读，回滚步骤已确认（见第 7 节）。

## 7. 回滚

回滚优先级：**旧工作副本 > 旧 LOCK > 旧数据备份**。任何一步失败都可以停在上一状态。

### 7.1 停止服务

```bash
# 找到并停止监听 3030 的进程（Git Bash 下不要依赖 $!/wait，见 EXP-0038）
netstat -ano | grep ":3030 " | grep LISTENING
taskkill //PID <PID> //T //F
```

### 7.2 切回旧工作副本

```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)
mv workbench/.work/zcode "workbench/.work/zcode.failed-$TS"
mv "workbench/.work/zcode.prev-<升级前TS>" workbench/.work/zcode
```

若升级时用了候选目录（`workbench/.work/upgrade-<ts>/candidate`）且尚未替换主副本，
直接丢弃候选即可，主副本无需动作。

### 7.3 恢复 LOCK 与参考

```bash
# LOCK 是版本控制文件；若已修改且未提交
git checkout -- references/LOCK.md
git diff -- references/LOCK.md   # 期望无输出

# 校验旧工作副本仍与 LOCK 匹配
bash scripts/verify-core-boundary.sh
```

如果 `references/zcode` 已被更新为新版本，而旧工作副本需要重新构建/校验，可：

- 在升级前把旧参考快照打包到 `artifacts/upgrade/<ts>/backup/references-zcode.tgz`
  （体积大时可选）；或
- 按旧 LOCK 中的 commit 重新下载对应 tarball；
- 或在回滚窗口内只使用旧工作副本，不重新拉取参考。

### 7.4 恢复数据（仅当新版本已写入不兼容数据）

```bash
mv workbench/.work/zcode-data "workbench/.work/zcode-data.before-restore-$TS"
tar -C workbench/.work -xzf "artifacts/upgrade/<ts>/backup/zcode-data.tgz"
```

恢复后启动并验证：

```bash
bash scripts/start-dcode.sh
bash scripts/healthcheck.sh
```

### 7.5 记录回滚证据

```bash
cp references/LOCK.md "artifacts/upgrade/$TS/LOCK.after-rollback.md"
git status --porcelain >"artifacts/upgrade/$TS/git-status.after-rollback.txt"
bash scripts/doctor.sh --json >"artifacts/upgrade/$TS/doctor.after-rollback.json" 2>&1 || true
```

## 8. 证据模板

每次升级/演练统一落在 `artifacts/upgrade/<UTC>/`（已 gitignore）：

```text
artifacts/upgrade/20261203T012345Z/
├── manifest.json                 # 演练脚本生成：步骤、耗时、状态、版本
├── versions.json                 # 版本快照（--clean 后仍可追溯）
├── logs/
│   ├── rehearse.log              # 总流程日志
│   ├── prepare.log
│   ├── install.log
│   ├── server-build.log
│   ├── cli-build.log
│   ├── ui-build.log
│   ├── ui-test.log
│   └── e2e.log
├── e2e/                          # e2e 截图 + phase2-smoke.log
├── backup/
│   └── zcode-data.tgz
├── LOCK.before.md
├── LOCK.after.md
├── version.before.json
├── version.after.json
├── doctor.before.json
└── doctor.after.json
```

`manifest.json` 结构（`scripts/rehearse-upgrade.sh` 实际输出）：

```json
{
  "startedAt": "2026-12-03T01:23:45Z",
  "finishedAt": "2026-12-03T01:35:00Z",
  "refCommit": "82a618d43999f50b22115cfba5d602ec2c6b9e8b",
  "candidatePath": "D:/开发工具/dcode/workbench/.work/upgrade-20261203T012345Z/candidate",
  "candidateRetained": true,
  "overallStatus": "success",
  "steps": [
    {
      "name": "install",
      "status": "success",
      "durationMs": 123456,
      "command": "HUSKY=0 pnpm install --frozen-lockfile --offline",
      "logPath": "D:/开发工具/dcode/artifacts/upgrade/20261203T012345Z/logs/install.log"
    }
  ],
  "versions": {
    "coreVersion": "4.2.0",
    "coreCommit": "82a618d43999f50b22115cfba5d602ec2c6b9e8b",
    "coreSource": "zai-org/ZCode@main",
    "uiVersion": "0.4.0",
    "node": "v24.23.0",
    "pnpm": "10.33.2",
    "platform": "win32-x64"
  }
}
```

步骤 `status` 取值：`success` / `failed` / `skipped`。失败时脚本退出码非 0，
候选与日志全部保留；`--clean` 只在全部成功时删除候选。

## 9. 无网络演练脚本

```bash
bash scripts/rehearse-upgrade.sh --help
bash scripts/rehearse-upgrade.sh --online     # 首次跨版本升级：联网/优先缓存生成并保存 workbench/lockfile，预热 store
bash scripts/rehearse-upgrade.sh --skip-e2e   # 离线快速流水线，不含浏览器冒烟
bash scripts/rehearse-upgrade.sh             # 离线完整流水线，含 e2e
bash scripts/rehearse-upgrade.sh --clean     # 成功后清理候选；失败仍保留
```

行为约定：

- 默认使用**当前锁定版本**（`references/zcode`），不访问网络；`pnpm install` 带
  `--offline`，缺包会明确失败而不是悄悄下载；`--online` 仅用于首次跨版本升级，
  会更新 `workbench/lockfile/` 并用 `--prefer-offline` 把新依赖 tarball 拉进本地 store；
- 候选目录 `workbench/.work/upgrade-<UTC>/candidate`，同一秒冲突追加 `-2`、`-3`；
  不覆盖、不删除旧候选；
- 从 `references/zcode` 复制时排除 `node_modules`、`dist`、`build`、`out`、
  `coverage`、`.turbo`、`.cache`、`.git` 等生成物；
- 复制 `workbench/apps/dcode-ui` 与 `dcode-desktop` 到候选，并向候选 `pnpm-workspace.yaml` 增加
  `  - apps/dcode-ui` 与 `  - apps/dcode-desktop`；
- 候选 lockfile 统一由 `scripts/core-lockfile.mjs` 准备（优先离线复用 `workbench/lockfile`，
  离线重算需加 `--online-lockfile` 或在 `--online` 下完成），**不再从旧工作副本复制 lockfile**；
- 构建顺序：server `tsup` → CLI `pnpm --filter "@zcode/cli..." build`（含 core `tsc` 类型检查） →
  UI build + `dist/version.json` → 单测 → 可选 e2e；
- 候选补丁并发回归（切换前也可单独跑）：`bash scripts/test-safe-tool-concurrency.sh --work <candidate路径>`；
- 产物：`artifacts/upgrade/<UTC>/manifest.json`、`logs/<step>.log`、`e2e/`；
- 退出码：0 成功；1 失败（保留现场）；2 参数/前置条件错误。

## 10. 常见失败与处理

| 现象 | 原因 | 处理 | 关联 |
| --- | --- | --- | --- |
| `ERR_PNPM_OUTDATED_LOCKFILE` | 改了 dcode `package.json` 依赖后未更新 `workbench/lockfile` | 运行 `node scripts/core-lockfile.mjs prepare --work workbench/.work/zcode` 更新并提交 `workbench/lockfile/`；跨版本升级加 `--online` | — |
| `spawn cmake ENOENT` | ZCode dev 脚本要求 cmake/VS | 不要用 `pnpm dev:web`；直接 `tsup` + CLI build | EXP-0009 |
| `Windows runtime host is missing` | 未设置 runtime host | `ZCODE_RUNTIME_HOST_PATH` 指向已安装 ZCode 的 exe | EXP-0009 |
| runtime host `win32Error: 193` | CLI 未构建，回退到 tsx shim | 先 `pnpm --filter "@zcode/cli..." build` | EXP-0009 |
| `update-references.sh` 卡住/超时 | GitHub 大 pack / 弱网 | 重试；确认使用 tarball 快照；不要无超时 `git clone` | EXP-0001/0005/0007 |
| pnpm/node 版本不对 | 未激活工具链或 corepack 选错版本 | `source .tools/activate.sh`，在目标仓库内确认 `pnpm --version` 与 `packageManager` 一致 | EXP-0002/0008 |
| 中文/长路径权限错误 | Windows 路径与文件锁 | 使用仓库内路径；重试复制；必要时先停进程 | EXP-0003/0006 |
| e2e 端口被占用 | 上一轮 Server/mock 未退出 | `netstat -ano` 找 PID，`taskkill //T //F`；或用 `DCODE_*_PORT` 换端口 | EXP-0038 |
| e2e 日志被清理 / 找不到 | 产物目录被脚本启动时清空 | 日志写到独立 `logs/`，不要写进会被清理的 `e2e/` 根 | EXP-0021 |
| 视觉基线差异 | 机器/字体/浏览器变化 | 先人工看截图；确认有意变更再 `--update` | EXP-0037 |
| 文件名仅大小写冲突 | Windows 文件系统不区分大小写 | 重命名避免 `foo.ts` / `Foo.tsx` | EXP-0025 |
| `sync-app.sh` 后 dist 消失 | 脚本会先删 `src`/`dist` | 重新 build，不要手写 dist | EXP-0027 |
| Git Bash 脚本 `wait` 卡住 | MSYS 后台作业与 Windows 进程树不一致 | 用端口 → PID → `taskkill //T //F`，不要 `wait` | EXP-0038 |

更多踩坑记录见 [../experience/log.md](../experience/log.md)。

## 11. 升级完成后的收尾

- [ ] `progress/status.md` 记录新 LOCK commit、回归结果、证据路径；
- [ ] 如涉及架构/集成缝变化，补 ADR；
- [ ] 新发现的问题写入 `experience/log.md`；
- [ ] 成功证据归档到 `artifacts/upgrade/<ts>/`，确认已 gitignore；
- [ ] 旧工作副本确认无用后再删除（建议保留至少一个发布周期）；
- [ ] 按团队约定提交（本文档不自动 commit）。
