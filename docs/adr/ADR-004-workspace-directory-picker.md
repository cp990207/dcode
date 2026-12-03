# ADR-004：工作区目录选择复用现有 RPC

- **状态**：接受
- **日期**：2026-12-03
- **决策者**：caope
- **相关**：[ADR-001](ADR-001-integration-architecture.md)、[ADR-002](ADR-002-ui-integration.md)、[Phase 6 计划](../plans/phase-6-polish.md)、[UI/UX 细节审计](../docs/research/uiux-polish-2026-12.md)

## 背景

“添加工作区”要求用户手写 Server 主机上的绝对路径，易错且不符合日常使用直觉。浏览器无法用 `showDirectoryPicker` 得到 Server 主机的绝对路径；需要一种在 Web UI 内浏览 Server 目录的方案。

约束：

- 不修改 `.work/zcode` 核心；`verify-core-boundary.sh` 会校验每个核心文件。
- 不新增 HTTP/WS API；Server 的 `http.ts` 属于核心且升级会被覆盖。
- 目录选择必须返回 Server 主机上的真实绝对路径，供 `saveProject` 校验。
- 失败时可退回手动输入。

## 决策

1. **复用现有 WebSocket RPC**：当前连接已经暴露 `IProjectService.readDirectory({ path, includeHidden })` 与 `ISystemService.info()`。
2. **使用 `projectService.readDirectory`，而不是直接 `fileService.readdir`**：
   - 它拒绝相对路径（`project.absolute-path-required`）；
   - 按 Server 平台 `path.normalize` 并返回规范化后的 `path`；
   - 与 `saveProject` 使用同一套目录规则；
   - 省略 `path` 时默认 Host 主目录。
3. **目录选择器放在现有“添加工作区”对话框内**，作为第二模式（手动 / 浏览），不叠加第二个 modal；Escape 先退出浏览模式。
4. **只展示目录**：客户端过滤 `type === "directory"`，保留 Server 的目录优先排序；隐藏 dotfiles，提供“显示隐藏目录”开关。
5. **客户端显示上限 500 项**：`totalDirectories`/`truncated` 由客户端计算；RPC 本身没有截断能力，超过上限时提示用路径继续定位。
6. **选择后回填路径与显示名称**，仍由 `ensureWorkspace → saveProject` 做最终存在性与目录校验；手动输入始终保留。
7. **不实现**：新建文件夹、盘符枚举、递归搜索、服务端超时/取消。这些都需要 sidecar 或核心改动，留待后续 ADR。

## 候选方案

| 方案 | 核心改动 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| 复用 `projectService.readDirectory`（现有 WS） | 无 | 零新增 API；路径规则与 `saveProject` 一致；已有鉴权/同源连接 | 无服务端上限/取消；拒绝相对路径；依赖私有 RPC | **采用** |
| 直接用 `fileService.readdir` | 无 | 已探测可用 | 不校验绝对路径，规则与 `saveProject` 不一致 | 仅作 legacy 回退 |
| dcode sidecar HTTP `/api/fs/list` | 无（新进程） | 可做 limit/truncate/mkdir/timeout | 第二进程/端口、鉴权、启动/停止/健康检查、CORS，成本高 | 后续按需 |
| 在核心 `http.ts` 加路由 | 有 | 同源 REST 简单 | 违反核心边界；升级被覆盖；需 ADR 与 manifest 变更 | 拒绝 |
| Server 主机原生目录对话框 | 无（平台代码） | 系统原生体验 | 需要交互式桌面；无头/远程不可用；跨平台复杂 | 拒绝（本阶段） |
| 浏览器 `showDirectoryPicker` | 无 | 无服务端工作 | 只给 handle，不给绝对路径，无法作为 workspace | 不可行 |

## 后果

- 正面：不新增 API、不改核心即可选择 Server 目录；路径与 `saveProject` 同规则；选择器可键盘操作、可回退手动输入。
- 负面/限制：
  - RPC 返回完整目录列表，500 只是显示上限；超大目录仍可能产生大 payload。
  - 网络盘/UNC 可能长时间阻塞 libuv 线程；选择器只做显式导航，不自动扫描 UNC。
  - Windows 隐藏属性不可见（只按 dot 前缀隐藏）。
  - 符号链接以逻辑路径展示；`saveProject` 会跟随链接，链接目标移动后工作区可能失效。
  - 无盘符枚举；从主目录/当前工作区/最近工作区或直接编辑路径到达其他盘。
- 安全：该 RPC 能力原本已暴露给已连接 Web 客户端；选择器不扩大服务端权限。当前 `start-dcode.sh` 未显式绑定回环地址，若需要 LAN 访问应设置 `ZCODE_SERVER_AUTH_TOKEN`；这属于运行安全 backlog，不在本 ADR 改变默认行为。

## 验证

- 探测：`systemService.info` + `fileService.readdir` 均可用；证据 `artifacts/p6/p6-0-dir-probe.txt`。
- E2E：`scripts/e2e-ux.mjs` 通过目录选择器添加第二工作区；Server 日志出现 `project.readDirectory` 调用。
- 单测：路径归一/父级/面包屑/根路径 12+ 用例；目录过滤/上限/错误映射用例。
- 适配层：`ZCodeSessionClient.listDirectory()` 优先 `projectService.readDirectory`，缺失时回退 `fileService.readdir`（并在客户端校验绝对路径）。

## 回滚

- 移除 `DirectoryPicker.tsx` 与 `listDirectory/getSystemInfo` 适配层，恢复“添加工作区”手写路径表单即可；无数据迁移、无核心文件变更。
