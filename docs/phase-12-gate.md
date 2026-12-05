# Phase 12 Gate G12：模型与 Provider 设置交互复刻（2026-12-04）

> 结论：**工程验收通过并已收口；桌面四项 4/4；全量回归绿；核心零修改**。分支 `phase/12-provider-ux` 已合并 `main`，tag `p12-done` / `phase-12-done` / `v0.12.0`。
> 分支：`phase/12-provider-ux`（基于 `main`，tag `p12-start`）。
> 计划：[plans/phase-12-provider-ux.md](../plans/phase-12-provider-ux.md)；审计：[docs/research/provider-settings-ux-2026-12.md](research/provider-settings-ux-2026-12.md)；交接：[progress/handoff-phase-12.md](../progress/handoff-phase-12.md)。
> 证据：`artifacts/p12/`（gitignored）、`artifacts/visual/`、`workbench/.work/zcode/apps/dcode-desktop/release/`。

## 1. 交付矩阵

| 编号 | 范围 | 状态 | 证据 |
| --- | --- | --- | --- |
| P12-0 | 审计、计划、分支、版本 | ✅ | `p12-start`；审计/计划落库；0.12.0；Phase 12 文案 |
| P12-1 | Provider 列表收口 | ✅ | `visibleProviders()`；账户/内置行下线；统计/搜索同步；单展开 |
| P12-2 | 添加 Provider 流程 | ✅ | 模板下拉 + 摘要 + 仅 Key；自定义模型行折叠；模式切换保留草稿 |
| P12-3 | Provider / 模型编辑 | ✅ | Key 掩码 + 更换/清除/撤销；模板协议只读；模型行折叠/保存/取消；删除危险区 |
| P12-4 | 样式与可访问性 | ✅ | 模板摘要/Key 行/折叠行/高级区；复选框复位；`aria-expanded`/`role=alert` |
| P12-5 | 回归与文档 | ✅ | 339 单测；Provider/UX/smoke×2/视觉/韧性/启动/数据/边界/doctor；桌面 4/4 |

## 2. 最终回归

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `bash scripts/build-dcode-ui.sh` | 成功（UI 0.12.0） |
| 单元/渲染 | `pnpm --filter @dcode/ui test` | 47 文件 / **339 通过** |
| Web 冒烟 | `bash scripts/e2e-smoke.sh` | 连续两次 PASS |
| Provider E2E | `bash scripts/e2e-provider.sh` | **PASS**（模板只填 Key/协议只读；切模板清空 Key；自定义模型展开；Key 掩码/更换/清除/撤销；测试连接成功/失败；模型增删） |
| UX E2E | `bash scripts/e2e-ux.sh` | **PASS**（导航「模型」；34 模板；摘要端点/获取 Key；列表仅用户 Provider；0.12.0 / Phase 12） |
| 视觉 | `bash scripts/e2e-visual.sh` | **52 张 PASS**（最终重跑；`palette-light-narrow` 3px 在容差内） |
| 韧性 | `bash scripts/e2e-resilience.sh` | PASS |
| 桌面专项 | `bash scripts/test-desktop.sh` | **4/4 PASS**（staging / lifecycle / win-unpacked / portable；ui 0.12.0；connected；theme=dark；empty-profile connected） |
| 启动 | `bash scripts/test-startup.sh` | 5 组 PASS |
| 数据 | `bash scripts/test-data-tools.sh` | 5 组 PASS |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | PASS（核心零修改） |
| 体检 | `bash scripts/doctor.sh --deep` | 19 OK / 1 WARN / 0 FAIL（WARN=未提交改动，符合开发中预期） |

## 3. 关键验收

**G1 列表只属于用户**

- 设置页只渲染 `templateId` 或 `personalConfig` 的 Provider；10 个 `account:*` 与纯内置 Provider 不进入列表、搜索、统计。
- `e2e-ux` 断言 Provider 行数 = 1（fixture 的 Mock），列表文本不含“账户/内置”。
- 一次只展开一个 Provider；打开添加卡片会收起当前行。

**G2 模板创建只填 Key**

- 模板模式：分组下拉（常用厂商 + 全部模板）→ 模板摘要（协议/端点/模型数/模型预览/获取 Key 外链）→ API Key（显示/隐藏）。
- 显示名称与 Base URL 覆盖在「高级设置」折叠内；`e2e-provider` 断言首屏无可见名称字段、高级默认收起。
- 模板 Provider 编辑器显示只读协议徽标，不渲染协议 `<select>`；`e2e-provider` 断言。

**G3 自定义创建分层**

- 自定义模式：显示名称、协议、Base URL、API Key；模型至少一个。
- 模型行折叠摘要显示模型 ID、思考/上下文/输出；新增行默认展开；请求映射移入行内高级折叠。
- `e2e-provider` 从自定义端点创建、发送消息收到 mock 回复、落盘断言协议/URL/模型/思考/上下文/输出。

**G4 编辑状态清晰**

- 已保存 Key：8 点掩码 + 更换 + 清除；清除暂存并在保存时生效，可撤销；新输入 Key 自动取消清除。
- 模型行折叠；展开后保存模型 / 取消（丢弃草稿）；测试连接成功/失败就地反馈。
- 删除 Provider 移入独立危险区，二次确认；模板模型无删除入口。

**G5 回归**

- 核心零修改；改动位于 `workbench/apps/dcode-ui`、`workbench/apps/dcode-desktop/package.json`、`scripts/`、文档。
- 新增 3 条单测（`visibleProviders`、clearKey、`providerDraft` 摘要）；`e2e-provider` 增加模板流程与 Key 更换/清除/撤销；`e2e-ux` 更新设置页断言；`e2e-smoke` 折叠断言改为等待布局后的 `innerText` 消除 flake。

## 4. 自评分

| 维度 | 评分 | 说明 |
| --- | --- | --- |
| 需求符合度 | 9.5/10 | 账户项下线、模板字段斟酌、DSH 列表/Key/模型交互均已落地 |
| 可验证性 | 9.5/10 | 纯函数单测 + 静态渲染 + 空数据 E2E + 落盘断言 + 桌面 4/4 |
| 代码质量 | 8.5/10 | Provider 表单仍较大，但纯逻辑与渲染边界清楚；无核心/RPC 变更 |
| 回归安全 | 9.5/10 | 全量回归绿；smoke 与视觉各出现过一次 flake，复跑通过并修复 smoke 断言 |
| 文档追溯 | 9/10 | 审计/计划/Gate/交接/experience/dogfooding 齐备 |

## 5. 已知限制

- 账户/内置 Provider 只是从设置页隐藏，数据仍在核心配置中；登录后的账户模型仍可能出现在模型下拉（本次不改模型选择链路）。
- 不实现模型发现（无 RPC）、模型显示名（无字段）、拖拽排序；Key 仍写入 gitignored `provider_config.json`，不做系统凭据库。
- 模板 Provider 的显示名称/Base URL 在高级折叠内；若用户频繁改 Base URL，可后续提升为常驻字段。
- 视觉回归首轮曾报告 2 张差异，重跑通过；`palette-light-narrow` 有 3px 抗锯齿差异（容差内）。
