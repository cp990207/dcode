# dcode 0.21.0 发布说明

> 日期：2026-12-25
> 阶段：Phase 28 ZCode 4.2.0 内核升级与打包验证提速
> 分支：升级分支 `chore/upgrade-zcode-4.2.0` 与发布分支 `chore/release-0.21.0` → `main`
> 版本 tag：`phase-28-done` / `v0.21.0`（annotated；最终指向与哈希在发布门禁通过后补录于本文档）

## 主要变化

- **ZCode 内核升级至 4.2.0（[ADR-015](adr/ADR-015-zcode-4.2.0-runtime-upgrade.md)）**：运行工作副本、参考快照与 `references/LOCK.md` 统一为 ZCode 4.2.0（`82a618d43999`）。保留并复核 ADR-010 只读 Bash 安全并发与 ADR-011 插件构建复用补丁；补 ADR-011 对 4.2.0 新增 `ZCODE_DESKTOP_AGENT_PREBUILT=1` 模式的保守回退保护，修复 ADR-010 权限规则加载失败 fail-closed 测试未被筛选正则命中的问题。
- **五分钟日常打包验证（[ADR-016](adr/ADR-016-five-minute-package-verification.md)）**：新增 `package` profile（`desktop` 同义），默认 300s 预算，一次 `dir` 打包（不压缩 zip/nsis/portable、不发布根目录 `release/`）+ win-unpacked 快速桌面回归 + 预算内受影响 E2E；预算外受影响套件显式记录 `deferredSteps`（顺延≠通过）。`merge` 改为 `dir` 构建、契约单测与类型检查去重；`release` 保留完整发布矩阵。
- **可复现依赖锁与安装加速**：`workbench/lockfile/` 入库并与参考 `pnpm-lock.yaml` 哈希绑定（跨版本以新参考锁为底重算，绝不复制旧版本工作副本锁文件）；`workspace-install.mjs` 在安装输入未变时跳过重复 `pnpm install`。
- **验证可靠性与宿主环境隔离**：步间运行时指纹改为共享遍历的 stat-token 缓存内容哈希；本地 `dir` 与 `--fast` 证据复用增加产物存在/未改动哨兵校验，压缩安装包与发布类步骤默认保持新鲜执行；原子写 rename 增加 Windows `EPERM/EBUSY/EACCES` 退避重试；`verify.mjs` 子进程与 `scripts/clean-env.sh` 隔离宿主终端 safe-delete 拦截与超大 MCP 环境变量。
- **分支与工程收尾**：本地合并升级分支，安全删除已合并本地与远端分支 `chore/reference-snapshots-4.2.0` 并清理旧 4.0.0 回滚工作副本（用户确认后执行）。

## 验证与产物（发布门禁通过后补录最终证据）

本版本在干净的 `main` 产品构建提交上执行 `--profile release --owner release` 完整矩阵（含正式 `zip`/`nsis`/`portable` 构建发布、桌面完整回归、full UX、108 张视觉基线、Provider、韧性、真实长 Bash liveness、核心边界与并发测试等）。具体 PASS 步骤数、产物 SHA-256、字节数与包内 `version.json` 核对结果将在发布收尾提交中补录到本节。
