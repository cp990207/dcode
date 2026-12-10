# ADR-007：桌面官方能力资产随包隔离初始化

- **状态**：接受
- **日期**：2026-12-09
- **相关**：[ADR-006](ADR-006-desktop-startup-storage-isolation.md)、[调研](../research/desktop-capabilities-and-release-layout-2026-12-09.md)

## 背景

ADR-006 将 dcode 的 ZCode 元数据隔离到专属 userData，避免会话、用量、Provider 与凭据串库。隔离后官方插件缓存也为空，而旧 dcode 打包只复制 `zcode.cjs`，没有复制上游桌面运行时 stage 的官方插件与内置技能包，导致能力页 MCP、Skills、Commands 均为空。

## 决策

1. 复用上游 `packages/desktop/scripts/prepare-agent-node-bundle.mjs` 构建官方插件 runtime，并 stage 到 `bundled-agents/<platform>/glm`。
2. dcode 将完整 `glm` 运行时内容复制到桌面 `server/`，使 `zcode.cjs` 与 `packages/*-plugin`、`packages/bundled-skills` 同级。
3. 官方能力资产属于只读产品资源；用户启停、MCP 配置、插件数据仍写入 dcode 专属 userData。
4. 不链接或导入真实 `~/.zcode` 的数据库、Provider、凭据或插件用户数据。
5. 能力页读取用户目录 MCP 配置后，将启用且去重后的 `mcpServers` 显式传给 Agent 状态接口，兼容 `.agents/mcp.json` fallback。

## 后果

- 正面：首次启动即可发现默认官方插件、Skills、Commands 与插件 MCP；升级时随桌面包更新，不依赖用户本机 ZCode 缓存。
- 负面：桌面包体积增加；需要维护与上游 staging 脚本的兼容验证。
- 回滚：恢复只复制 `zcode.cjs` 的 staging 行为；不涉及用户数据迁移。
