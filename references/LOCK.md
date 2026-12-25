# References Lock

> 本文件由 `scripts/update-references.sh` 自动生成，请勿手工编辑。
> 生成时间：2026-12-25 09:48:57 +0800

| 目录 | 用途 | 仓库 | 分支 | Commit | 获取方式 | 时间 |
| --- | --- | --- | --- | --- | --- | --- |
| `zcode` | ZCode 客户端 / 服务端 / CLI 源码 | https://github.com/zai-org/ZCode | main | `82a618d43999` | tarball | 2026-12-25T09:45:24+08:00 |
| `dsh` | DeepSeek Harness 源码 | https://github.com/deepseek-ai/deepseek-harness | master | `e018ed8b99ec` | tarball | 2026-12-25T09:47:34+08:00 |
| `zcode-plugins` | ZCode 官方插件市场与 UI Plugin 示例 | https://github.com/zai-org/zcode-plugins | main | `44668e8e3beb` | tarball | 2026-12-25T09:48:51+08:00 |
| `cordis` | DSH 依赖的插件框架 | https://github.com/cordiverse/cordis | main | `8dece7f6eaa8` | git (shallow) | 2026-12-21 |

## 说明

- 大仓库因本机网络对 github.com 大 pack 传输不稳定，使用 codeload tarball 快照；小仓库使用浅克隆。
- 所有参考源码均不纳入本仓库版本管理（见根目录 `.gitignore`），上游 commit 记录在上表。
- tarball 快照按 commit 下载，目录内 `.dcode-source.json` 记录仓库、分支、commit、获取时间。
- 升级参考版本：运行 `scripts/update-references.sh`，然后重新核对架构笔记与适配层。
- 许可证：ZCode 为 Apache-2.0；DSH、Cordis 为 MIT；zcode-plugins 为 Apache-2.0。引用代码时保留版权与许可声明。
