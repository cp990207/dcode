# ADR-008：根目录 release 作为稳定产物发布目录

- **状态**：接受
- **日期**：2026-12-09
- **相关**：[ADR-005](ADR-005-electron-desktop-shell.md)、[调研](../research/desktop-capabilities-and-release-layout-2026-12-09.md)

## 背景

桌面包长期只写入 `workbench/.work/zcode/apps/dcode-desktop/release/`。该路径适合构建工具，但不利于日常查找、启动和分发。

## 决策

1. 保留内部 `apps/dcode-desktop/release/` 作为 electron-builder 工作目录，避免破坏现有测试与工具路径。
2. 构建完成后由 `scripts/publish-desktop-artifacts.mjs` 将产物发布到仓库根目录 `release/`。
3. 发布内容包括请求的 zip/NSIS/portable，以及构建过程中存在的 `win-unpacked/`。
4. 发布目录生成 `manifest.json`，记录产品版本、目标、文件大小与 SHA-256。
5. `release/` 保持 gitignored，不提交二进制产物。

## 后果

- 正面：用户可直接在仓库根目录 `release/` 找到并启动产物；发布清单可校验完整性。
- 负面：同一产物在内部 release 与根目录 release 各保留一份，占用额外磁盘；发布步骤必须幂等。
- 回滚：移除发布脚本调用与根目录 `release/`，不影响内部构建产物。
