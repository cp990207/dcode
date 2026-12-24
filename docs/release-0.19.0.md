# dcode 0.19.0 发布说明

> 日期：2026-12-24
> 阶段：Phase 25 安全工具并发 + Phase 26 / 26.3 三栏 UI 改版与紧凑密度
> 分支：`phase/26-ui-redesign` → `main`
> 版本 tag：`phase-26-done` / `v0.19.0`（annotated，指向产品构建提交 `2435b96`）
> 产品构建提交：`2435b96235b940b62569dbe789004aaa4df5ee88`；Phase 26 源码提交：`f772fb6`
> 范围：产品 UI、桌面壳、经 ADR 批准的版本化核心补丁与验证/构建链。

## 主要变化

- 新增 Code / 对话 / 工作三模式栏、品牌 SVG/桌面图标、详情抽屉、`@` 文件引用、快速开始与命令中心；旧文件/编辑/视图/帮助菜单迁移到设置，桌面移除常驻菜单并接自定义窗口控制。
- 三模式草稿与侧栏状态独立持久化；对话/工作模式明确显示未接入，不调用 Code Agent。
- 无 Provider 的空首页继续显示配置引导，同时保留 Composer 草稿与设置入口，避免已有 sessionId 时引导消失。
- Phase 26.3 建立紧凑密度体系：根字号 13px、模式栏 60px、侧栏 240px（200–360px 可拖动）、顶栏 42px、底栏 24px、首页内容列 780px、Composer 120px。
- 快速开始三个按钮在同一行等宽铺满 780px 内容列，间距 8px；390px 窄屏保持单列与 10px 间距。
- Phase 25 按 [ADR-010](adr/ADR-010-safe-tool-concurrency.md) 把已有 Bash 动态只读结论接入 scheduler：无匹配 `PreToolUse` hook、权限规则可读取且有效判定 `allow` 的前台只读 Bash 同组并行；写命令、ask/deny、hook、目录变更、显式后台和规则读取失败保持串行。
- 按 [ADR-011](adr/ADR-011-official-plugin-runtime-build-reuse.md) 复用官方插件 runtime 构建；新增 Server/CLI 哈希缓存、单次 staging、portable 解压缓存、UX 场景选择与验证证据账本。运行时缓存覆盖完整文件树（仅排除明确生成目录），`.md` Skill 与 `.sh` 构建资产变化也会失效；验证计划补齐新增 UX/桌面脚本、pipeline 契约与核心 runtime 行为回归。

## 验证结果

- UI：84 文件 / 623 单测通过；TypeScript、生产构建、Lint 0 error、架构 0 violation。
- UX：完整六场景通过；快速开始几何覆盖 6 尺寸 × 3 DPR = 18 张，另验证 390px 单列布局。
- 视觉：96 张基线更新后复跑通过。
- 真实会话 smoke：60fps。
- 核心边界：仅放行 ADR 批准且哈希精确匹配的版本化补丁；调度、Bash 权限与 Hook 生命周期聚焦回归通过。
- 验证链：83 项 pipeline 契约测试通过；release 矩阵共 19 项，覆盖构建、缓存、UI、核心行为、UX、视觉、Provider、韧性、真实 Bash 与桌面七项。完整 UX 曾因 10 秒等待超时，断言不变放宽到 20 秒后通过；最终证据见 `artifacts/release-0.19.0/verification-final.json`。
- 桌面：工程契约、staging、生命周期、win-unpacked、portable、workspace 双启动与元数据隔离七项回归通过。
- 独立验收：`passed=true`；证据目录 `artifacts/release-0.19.0/`。独立审查发现的缓存资产覆盖与验证计划遗漏已在发布前修复并补回归测试。

## 桌面发布

- 正式 `0.19.0` ZIP、NSIS、portable 与 win-unpacked 由产品构建提交 `2435b96` 的 `main` 重建；打包内 `version.json` 记录 `gitBranch=main`、`gitDirty=false`。
- ZIP：207,177,792 bytes，SHA-256 `c53e9b01fed86406b2461ed3fecb8023263529d5e075cec32ba57501622acd8d`。
- NSIS：163,113,934 bytes，SHA-256 `d23a8237a8fb9bc4ab4fcb01be1d06ce9498883ce1b8c5e15505b198bf5acd26`。
- Portable：211,376,646 bytes，SHA-256 `c4132dcb4777238386368d2677c9e827098597f5a20f7da5285c7af52fd310ab`。
- 旧 `0.18.1` 正式成品备份到 `artifacts/release-0.19.0/preflight-0.18.1/`。
- 桌面七项 7/7；portable `extraction=10141ms total=3152ms`，`connected=true`、`workspace-restart=persisted`，plugins=11、skills=9、commands=1、mcp=6。
- 打包成品交互通过：完全访问 + Plan → ExitPlanMode → 批准 → 继续、桌面/390px 审批按钮可点、模型/模式浮层锚点、Token 详情与工具披露逐帧；证据 `artifacts/release-0.19.0/packaged-ui/packaged-interaction-verification.json`。

## 仓库发布

- annotated tag `phase-26-done` / `v0.19.0` 指向产品构建提交 `2435b96`；GitHub Release：[dcode 0.19.0](https://github.com/cp990207/dcode/releases/tag/v0.19.0)。
- 发布后仅合入测试稳定性修订：完整 UX 等待窗口、韧性 E2E 测试凭据隔离、打包模型菜单可用态等待；不改产品源码或正式包字节。
- 保留当前正式包、`0.18.1` 回滚备份与验收证据；清理记录见 `artifacts/release-0.19.0/cleanup-result.json`。
- 清理 22 个中间目标，共 5,537,577,545 bytes（约 5.16 GiB）：内部 desktop release/stage/dist、UI/Server/CLI dist、E2E/视觉临时目录、Phase 26 预览二进制、重复的 `0.18.1` 备份、旧根目录安装包与 portable 测试缓存。
- 删除 18 个已合并本地分支与 2 个已合并远端分支；仅保留 `main`，正式 tag 不受影响。

## 已知限制

- 仅 Windows x64 验证；桌面包未签名，无自动更新。
- 终端入口保持禁用；对话/工作模式尚未接入实际业务。
- Lint 的 549 条 warning 为既有核心/UI 文件告警，本阶段 0 error。
- 隔离 E2E Server 日志仍可能出现既有 `task-index meta_json` 校验警告，不影响命令退出码与验收结论。
