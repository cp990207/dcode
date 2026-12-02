# 开发工作台

自研代码放在这里。当前为空；UI 集成实现方式待 [ADR-002](../docs/adr/ADR-002-ui-integration.md) 决定。

## 架构约定（ADR-001）

- **底座**：ZCode Agent 核心（agent loop、工具、权限、会话、模型接入、上下文管理），默认只读、不重写。
- **UI**：DSH 风格，代码放在本目录；可复用 DSH 组件（MIT，保留声明）。
- **集成缝**：优先放在 ZCode 客户端/服务端协议边界。
- **核心变更**：确需修改 ZCode 核心时，先写 ADR，说明原因、范围与回滚方案。

## 工程约定（暂定）

- 新 UI 源码：`workbench/apps/dcode-ui`（React 19 + Vite）。
- 同步到 ZCode 工作副本：`bash workbench/scripts/sync-app.sh`。
- 构建/测试：`pnpm --filter @dcode/ui build` / `test`。
- 未来作为独立 workspace 根（如 pnpm workspace），不直接依赖 `references/` 下的源码路径。
- 需要复用上游代码时，以包/适配层形式引入，并记录来源与许可。
- 构建产物、截图、实验数据放 `artifacts/`，不提交。
- 每个模块的 README 说明职责、边界与运行方式。
