# ADR-016：五分钟日常打包验证门禁与分层缓存策略

- **状态**：接受
- **日期**：2026-12-25
- **决策者**：caope

## 背景

用户反馈每次修改完成后的打包验证耗时过长，希望控制在约 5 分钟。实测发现：

1. `desktop` profile 名义上是“桌面快速迭代”，实际调用 `build-desktop.sh`（默认压缩 zip+nsis+portable 并复制根目录 release，381s）与 `test-desktop.sh` full（293s），合计约 11 分钟。
2. `merge` 中的 `desktop-build` 漏传 `dir` 参数，产生与压缩包相关的约 324s 构建，却只测 `win-unpacked`。
3. 同一批契约单测在 `pipeline-tests` 与 `test-desktop.sh` 内重复执行；只改单测文件也会触发全套打包与 E2E。
4. `verify.mjs` 每一步前后全量读取哈希大量与 dcode 运行时无关的文件（含上游 desktop 测试、web/ui），单步固定开销 4–8s，且缓存 token 漏统计 `.md` 等非代码资产。
5. 完整发布验证矩阵（zip/nsis/portable 压缩 + full 桌面 + 108 张视觉 + 全量 UX/Provider/韧性）物理上无法在 5 分钟内跑完。

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 直接删掉视觉/Provider/韧性/桌面测试或削弱断言 | 表面快 | 牺牲质量且隐瞒风险 | 拒绝 |
| 所有打包验证一律只跑单测 | 极快 | 打包产物是否真的可启动/连 Server 没有验证 | 拒绝 |
| 分层 profile + 日常打包 300s 透明预算 + 精准消除构建/测试重复 + 安全缓存 | 日常打包 5 分钟左右，产物真实验证，顺延项显式可见，正式发布保持完整 | 顺延套件需在 merge/release 或指定命令补跑 | **采用** |

## 决策

1. **Profile 职责**：
   - `docs`：仅 `git diff --check`。
   - `quick`：开发自测；UI 单测/类型（按改动）、静态门控、一次 `build-ui`（仅 UI/运行时受影响且非纯测试改动）、smoke 与聚焦 UX；不跑桌面打包。
   - `package`（新增）与 `desktop`（同义别名）：**日常打包验证**，默认预算 `budgetSeconds=300`（`--budget-seconds 0` 关闭预算上限）。打包骨架固定保留：`diff-check`、UI 单测、`lint`、**一次 `bash scripts/build-desktop.sh dir`**（显式 `DCODE_SKIP_PUBLISH=1`，不压缩 zip/nsis/portable、不发布根目录 `release/`，其内部 `build-dcode-ui.sh` 已执行同一命令 `tsc -p tsconfig.json --noEmit` 与 Vite 构建）、`bash scripts/test-desktop.sh --fast --skip-unit`（真实 win-unpacked 启动、chat IPC、产物烟测与工作区重启）。按改动面纳入骨架：UI/桌面改动加 `architecture`；核心/锁文件改动加全量 `core-boundary`；核心补丁/边界脚本改动加 `core-boundary-tests`；`pipeline-tests` 在验证脚本自身变更时跑含 `verify.test.mjs` 的 10 文件全集（实测约 37s），否则在需要时跑不含 `verify.test.mjs` 的快契约子集（实测约 2s）。其余 E2E（`core-runtime`、`smoke`、聚焦 `ux`、`redesign`、`doctor-test`、`resilience`、`provider`、`visual`、`tool-liveness` 等）按优先级在剩余预算内装入；未装入项写入 `plan.deferred` 与报告 `deferredSteps` 并打印说明，候选 step 的聚焦命令与估算在预算筛选和最终计划中保持同一对象。
   - `merge`：合并门禁，不使用 300s 顺延裁剪；按改动面选受影响套件，桌面构建同样改为 `dir` + `DCODE_SKIP_PUBLISH=1` + `test-desktop.sh --fast --skip-unit`。
   - `release`：正式发布门禁，永远忽略预算并执行完整矩阵一次（含 zip/nsis/portable、桌面 full、full UX、108 视觉等）。
2. **消除重复与误触发**：
   - `test-desktop.sh` 支持 `--skip-unit`（仅跳过其中的 `node --test` 契约单测段，staging 资源校验与真实 Electron/产物回归照常）；独立不带 `--skip-unit` 调用行为完全不变。
   - `pipeline-tests` 覆盖脚本契约/缓存/验证单测并集，计划内只跑一次。
   - `workbench/apps/**` 下仅改 `*.test.ts(x)` / `*.spec.ts(x)` 时只跑单元/类型/静态检查，不触发构建与 E2E；仅改测试脚本 `scripts/*.test.mjs` 时只跑 `pipeline-tests` 与静态检查。
   - 更新历史估算为 4.2.0 本机实测值（如 full UX ~110s、视觉 ~78s、桌面 full ~275s、热/冷运行时 `dir` 构建分别 ~98s / ~240s、win-unpacked 快速桌面回归 ~105s、`core-runtime` ~42s）；由入口计算一次 `runtimeCurrent` 传给**纯函数**计划器（禁止计划器每次调用都重算运行时全量哈希，否则会把自身单测拖到 ~50s）。`ui-typecheck` 在已包含 `build-ui` 或 `desktop-build` 的步骤中去重（build 内部已执行同一 `tsc --noEmit`），仅在无构建步骤的纯测试改动中单跑；`release` 保留全部独立步骤不裁剪。
3. **运行时指纹精确化与加速**：
   - 哈希范围改为 `@zcode/server`、`@zcode/cli`、`@zcode/services`、`@zcode/client` 及官方插件 runtime 的真实 workspace 依赖闭包（目录列表显式固定并加契约测试核对），外加 `apps/zcode-cli/packages` 下全部官方插件与 `bundled-skills` 源资产、`packages/desktop` 构建脚本与 package.json、根 `scripts/` 与根构建配置、`workbench/patches`、`workbench/lockfile`；不再哈希无关的上游 `packages/desktop/test`、`packages/ui`、`packages/web` 或桌面 `packages/desktop/src` 应用代码。
   - 指纹跳过 `.tsbuildinfo` 增量元数据；移除 `references/LOCK.md`（ZCode 版本已由工作副本 `.dcode-source.json` 与源码树精确哈希锁定，避免 DSH 参考更新误伤 ZCode 缓存）。
   - token 与内容指纹共用同一遍历器，token 统计全部非排除文件（含 `.md` Skill）的 `path/mode/size/mtimeMs/ctimeMs`，token 不变才复用指纹；内容哈希对未变 `(size, mtimeMs, ctimeMs, mode)` 的单文件做进程内记忆。
4. **分层证据缓存**（仅 `verify.mjs` 未加 `--fresh` 时生效）：
   - 默认 fresh（除非显式 `--cache-release`）：无 `dir` 的 `desktop-build`（即压缩安装包）、未显式 `DCODE_SKIP_PUBLISH=1` 的 `desktop-build`、不带 `--fast` 的 `desktop-test`，以及所有 publish/package/artifact 发布类步骤。
   - 允许按输入指纹复用：普通测试/静态/E2E 步骤、`build-ui`、显式 `DCODE_SKIP_PUBLISH=1` 且目标仅为 `dir` 的 `desktop-build`、带 `--fast` 的 `desktop-test`。
   - 对声明了 `cacheOutputs` 的步骤（`build-ui` → `dist/index.html` 与 `dist/version.json`；`dir` 构建与 `desktop-test --fast` → `win-unpacked/dcode.exe`），缓存命中前必须校验文件存在且 `size`/`mtimeMs`（及 ≤32 MiB 文件的 `sha256`）与写入证据时一致，防止产物被删改后假复用。
5. **冻结安装快路径**：`scripts/workspace-install.mjs` 对 `pnpm-lock.yaml`、根与 dcode workspace `package.json`、`pnpm-workspace.yaml`、`.npmrc`、Node/pnpm 版本及 `.modules.yaml` 计算指纹；匹配且 `.modules.yaml` 存在时跳过重复的 `pnpm install --frozen-lockfile` 解析，任何不一致照常执行 `HUSKY=0 pnpm install --frozen-lockfile`。`build-dcode-ui.sh` 使用此入口。
6. **可复现工具链环境**：新增 `scripts/clean-env.sh`（`source` 使用），供在 WorkBuddy 终端手动执行 bash 脚本前剥离 safe-bin 路径与导出函数钩子；`core-lockfile.mjs`、`workspace-install.mjs`、`verification-cache.mjs`、`verification-runner.mjs` 的原子 rename 增加 `EPERM/EBUSY/EACCES` 有限退避重试，防 Windows Defender/索引器并发偶发锁。
7. **WorkBuddy 宿主环境隔离**（呼应 EXP-0130）：`verification-command.mjs` 为子进程剔除 `BASH_ENV`、`BASH_FUNC_rm/rmdir/unlink`、`CODEBUDDY_MCP_CONFIG`、`CODEBUDDY_SAFE_DELETE_*`、PATH 中的 `safe-bin`/`sandbox-center-runtime-kit` shim 与 `NODE_OPTIONS` 中的宿主语言 shim，并设 `TMPDIR=/tmp`（保留 `TEMP`/`TMP`）；`findWindowsBash` 支持 `CODEBUDDY_CODE_GIT_BASH_PATH` 与 PortableGit `mingw64/bin` 布局。

## 后果

- 正面：日常改完代码的打包验证有明确 5 分钟级路径且真实验证 `win-unpacked`；merge 去掉无意义的压缩包构建；步间快照开销大幅下降；回滚与证据账本保持可审计。
- 负面与边界：
  - 冷运行时缓存（如刚升级内核或修改 Server/CLI 源码）时 `dir` 构建本身约 3 分钟，骨架总耗时可能接近或略超 5 分钟；工具会如实报告实际耗时与超预算警告，不为凑数字跳过打包或测试。
  - 预算顺延只是推迟执行，不等于通过；`merge`/`release` 或手动命令可完整覆盖。

## 验证

- 扩充 `test-verification-plan.test.mjs` 与 `verify.test.mjs` 覆盖：`package`/`desktop` 预算装入与显式顺延、纯测试文件改动不打包、`dir` 命令不含 zip/nsis/portable、缓存策略矩阵、产物哨兵失效即拒绝复用、指纹 token 对 `.md` 变更敏感且跳过无关目录、安装 stamp 命中/失效、宿主环境变量清理。
- 在 4.2.0 工作副本上实测一次 `package` profile 墙钟耗时并记录到升级证据与 `progress/status.md`。
