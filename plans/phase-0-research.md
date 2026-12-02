# Phase 0：集成缝验证与决策计划

> 状态：进行中（0.1 已完成；ADR-001 已接受）
> 目标：确定“**不改 ZCode Agent 核心，如何把 UI 换成 DSH 风格**”
> 时间盒：建议 4–6 个工作日（比初版收窄）

## 0. 已确认的决策

| 决策 | 结论 | 来源 |
| --- | --- | --- |
| 架构底座 | **ZCode Agent 核心**：agent loop、工具、权限、会话、模型接入、上下文管理 | [ADR-001](../docs/adr/ADR-001-integration-architecture.md)（2026-12-02） |
| UI 基座 | **DSH 风格**：时间线、工具卡、diff、审批、计划、用量 | 同上 |
| 集成缝 | ZCode 客户端/服务端协议边界；优先不动 Agent 核心 | 同上 |
| 核心变更约束 | 任何对 ZCode Agent 核心的修改必须另立 ADR | 同上 |
| 首发平台 | Web 优先 | 2026-12-02 评审 |
| 参考源码管理 | 大仓库 tarball 快照、cordis 浅克隆；commit 锁定在 `references/LOCK.md` | 2026-12-02 评审 + 网络适配 |
| 偏好问题 | 原 6 个问题暂缓回答，不阻塞 Phase 0 | 2026-12-02 评审 |

## 1. 任务分解

### 0.1 工作区初始化 ✅（2026-12-02）

- 目录骨架、Git 仓库、参考源码、脚本、文档模板。
- 产物：`references/LOCK.md`、`progress/status.md`、`docs/adr/ADR-001-integration-architecture.md`。

### 0.2 双系统体验基线（建议 1–2 天）

> 执行清单：[phase-0.2-ux-baseline.md](phase-0.2-ux-baseline.md)
> 记录模板：[docs/research/ux-baseline.md](../docs/research/ux-baseline.md)

**目的**：把“喜欢 DSH 的 UI”拆成可执行的 UI 需求清单，同时记录 ZCode 现有界面作为对照。

步骤：

1. 跑通 DSH Web（`pnpm install && pnpm build && pnpm dsh web`）。
2. 跑通 ZCode（优先 `--web`，必要时桌面端）。
3. 用同一组任务分别体验：新建会话、读码问答、跨文件修改、跑测试失败后修复、权限审批、长任务中断/恢复。
4. 记录交互差异与信息展示差异。

观察维度（逐项截图/录屏）：

- 会话时间线：消息分组、折叠、状态、耗时
- 工具调用：参数/结果展示、错误、重试、并行
- 文件变更：diff 形式、跳转、接受/拒绝
- 审批：触发时机、选项、风险说明
- 计划/待办：生成、更新、完成态
- 上下文：token 用量、压缩提示
- 导航：会话列表、工作区切换、搜索
- 异常：断流、超时、模型错误、工具失败

产物：

- `docs/research/ux-baseline.md`（差异表 + “必须保留 / 可以放弃”清单）
- `artifacts/ux-baseline/`（截图，gitignore）

### 0.3 ZCode 协议/核心边界 + DSH UI 盘点（建议 2–3 天）

**目标**：回答“UI 能从哪个边界替换”“哪些代码绝对不能动”“DSH 的哪些 UI 资产可复用”。

**ZCode 侧问题**：

1. **Z1 通信协议**：前端与后端/Agent 使用什么协议（HTTP / WebSocket / JSON-RPC / stdio）？一次会话的事件流结构是什么？
2. **Z2 替换缝**：前端与业务逻辑的耦合边界在哪里？替换前端需要改哪些包、哪些接口？
3. **Z3 核心边界**：agent loop、工具系统、权限、会话、模型接入分别落在哪些包/目录？哪些是“不可动”的核心？
4. **Z4 运行形态**：`--web` / server / CLI 的启动方式、认证、会话生命周期、工作区管理？
5. **Z5 扩展点**：MCP、Skills、Hooks、计划模式等扩展是否与 UI 耦合？换 UI 后是否仍可用？

**DSH 侧问题**：

6. **D1 数据层**：Web UI 的 transport / store 是否可替换？事件如何驱动视图？
7. **D3 组件复用**：时间线、工具卡、diff、审批、计划、用量等组件能否独立构建与复用？依赖 Cordis 到什么程度？
8. **D2（仅参考）**：DSH 的插件架构与 profile 机制，作为设计参考，不再作为集成底座。

**交叉问题**：

9. **X1 事件映射**：ZCode 事件 → DSH 展示模型的字段对照与缺口。
10. **X2 许可合规**：DSH 组件复用的 MIT 声明要求；ZCode 侧 Apache-2.0 的 NOTICE 要求。

产物：

- `docs/research/zcode-agent-boundary.md`（核心/非核心清单 + 不可动规则）
- `docs/research/zcode-ui-protocol.md`（协议、事件样本、会话生命周期）
- `docs/research/dsh-ui-inventory.md`（组件、数据模型、复用成本）
- `docs/research/event-model-mapping.md`（映射表 + 缺口）

### 0.4 UI 集成方式与 Spike（建议 1–2 天）

架构已定（ZCode 核心 + DSH UI），本节只决定**实现方式**：

- **I1：fork ZCode 前端**，保留其服务端与 Agent，替换 UI 层。
- **I2：新 UI 壳**，按 ZCode 协议独立实现前端（参考/复用 DSH 组件）。
- **I3：DSH Web 客户端 fork + 适配器**，把数据源接到 ZCode 协议。
- **I4：混合**，先用 I1 快速出 MVP，再演进到 I2/I3。

每个方案给出：需要改哪里、工作量、风险、证伪条件。详见第 3 节。

Spike 清单见第 4 节，全部限时，结论只有“通过/不通过/部分通过”。

### 0.5 ADR-002 决策（建议 0.5 天）

- 汇总对比矩阵与 Spike 结论。
- 写 `docs/adr/ADR-002-ui-integration.md`。
- 冻结 Phase 1 MVP 范围（Must/Should/Could），写入 `plans/phase-1-mvp.md`。

## 2. 研究问题清单

| 编号 | 问题 | 影响 | 状态 |
| --- | --- | --- | --- |
| Z1 | ZCode 是否有可外部订阅的结构化事件流 | 决定 I2/I3 是否可行 | 待验证 |
| Z2 | ZCode 前端与 Agent 的耦合边界 | 决定 I1 的改动范围 | 待验证 |
| Z3 | ZCode Agent 核心的文件/包边界 | 决定“不可动”清单 | 待验证 |
| Z4 | ZCode Web/server 的启动、认证与会话生命周期 | 决定新 UI 的接入方式 | 待验证 |
| Z5 | MCP / Skills / Hooks / 计划模式是否与 UI 耦合 | 决定能力暴露范围 | 待验证 |
| D1 | DSH Web 前端的数据层可替换性 | 决定 I3 是否可行 | 待验证 |
| D3 | DSH UI 组件的独立复用成本 | 决定 UI 复用比例 | 待验证 |
| D2 | DSH 插件架构（仅参考） | 设计参考，不阻塞 | 参考 |
| X1 | 两端事件模型缺口 | 决定适配层工作量 | 待验证 |
| X2 | 许可与依赖合规 | 决定可复用范围 | 待验证 |

## 3. UI 集成实现方式（架构已定，只选实现）

### I1：fork ZCode 前端

- **思路**：保留 ZCode 服务端与 Agent 核心，在其前端仓库内替换 UI 层，按 DSH 风格重做页面与组件。
- **优点**：协议、会话、权限等现成；改动集中在 UI；风险可观察。
- **风险**：ZCode 前端构建重；UI 与其状态管理/协议可能深耦合；上游前端升级合并成本。
- **关键验证**：Z2、Z3。
- **证伪信号**：替换 UI 必须改服务端或 Agent 核心；或前端包无法独立构建。

### I2：新 UI 壳 + ZCode 协议

- **思路**：独立前端项目，按 ZCode 的协议接入 Agent；DSH 组件/设计作为参考或复用。
- **优点**：UI 最自由；与 ZCode 核心解耦最彻底；可按 DSH 信息架构设计。
- **风险**：协议适配与状态同步工作量大；审批/中断等控制流需自己实现；需维护前端。
- **关键验证**：Z1、Z4、X1。
- **证伪信号**：ZCode 无稳定结构化事件流；或关键控制流（审批、中断、恢复）无法从外部驱动。

### I3：DSH Web 客户端 fork + 适配器

- **思路**：以 DSH 的 Web 客户端为 UI 基座，把数据源替换为 ZCode 协议适配器。
- **优点**：UI 还原度最高；复用 DSH 的时间线与组件。
- **风险**：DSH 前端 store 与协议耦合；ZCode 事件需大量映射；双上游升级。
- **关键验证**：D1、D3、X1。
- **证伪信号**：DSH 前端数据层无法替换；或组件依赖 Cordis 运行时无法拆分。

### I4：混合路线

- **思路**：先用 I1 做 MVP（最快可用），同时验证 I2/I3 的长期可行性，后续迁移。
- **优点**：短期交付快，长期不被 fork 锁死。
- **风险**：两次 UI 建设；迁移成本。
- **关键验证**：I1 的 MVP 速度 + I2/I3 的可行性。

## 4. Spike 计划

| 编号 | 验证内容 | 做法 | 通过标准 | 失败信号 | 时间盒 |
| --- | --- | --- | --- | --- | --- |
| S1 | ZCode 结构化事件流 | 启动 ZCode Web/server，抓取一次含工具调用的会话事件 | 能拿到消息增量、工具调用、审批、结果的结构化数据 | 只有渲染后文本或无法外部订阅 | 0.5–1 天 |
| S2 | ZCode 前端替换缝 | 定位前端入口、状态管理与 transport；尝试最小页面/改造接入 | 不改服务端与 Agent 核心即可渲染一次会话 | 必须改服务端/核心 | 0.5–1 天 |
| S3 | DSH UI 组件独立复用 | 在空白页面渲染 DSH 时间线/工具卡/diff 组件 | 可独立构建与渲染，许可允许 | 组件依赖 Cordis 运行时无法拆分 | 0.5–1 天 |
| S4 | 事件模型映射 | 产出 ZCode → DSH 展示模型字段对照表 | MVP 所需事件全部有来源或可派生 | 关键事件（审批/diff）缺失且无法补 | 0.5 天 |
| S5（可选） | 运行与会话生命周期 | 验证 ZCode server 的启动、认证、工作区、会话恢复 | 新 UI 可独立连接并恢复会话 | 生命周期只能由原桌面壳驱动 | 0.5 天 |

Spike 规则：

- 先写“要证伪什么”，再动手；
- 限时，超时即记录“未决”并升级评审；
- 代码放 `artifacts/spikes/`（不入库）或独立临时分支，不污染 `workbench/`；
- **Spike 不得修改 ZCode Agent 核心**；确需修改时先记录原因并立 ADR。

## 5. 评估维度

| 维度 | 权重 | 说明 |
| --- | --- | --- |
| ZCode 核心零修改 | 25% | 是否只动 UI/适配层 |
| UI 还原度 | 20% | 时间线、工具卡、diff、审批、计划 |
| 实现工作量 | 20% | 到 MVP 的人日估算 |
| 可维护性 / 上游跟进 | 15% | 适配层厚度、升级成本 |
| 技术风险 | 10% | 关键假设是否已验证 |
| 许可合规 | 5% | DSH MIT / ZCode Apache-2.0 声明 |
| Windows 兼容 | 5% | 构建、路径、原生依赖 |

评分 1–5 分，加权后形成对比矩阵，写入 ADR-002。

## 6. 交付物清单

| 交付物 | 路径 | 状态 |
| --- | --- | --- |
| 体验基线差异表 | `docs/research/ux-baseline.md` | 待开始 |
| ZCode 核心边界 | `docs/research/zcode-agent-boundary.md` | 待开始 |
| ZCode UI 协议 | `docs/research/zcode-ui-protocol.md` | 待开始 |
| DSH UI 盘点 | `docs/research/dsh-ui-inventory.md` | 待开始 |
| 事件模型映射 | `docs/research/event-model-mapping.md` | 待开始 |
| Spike 结论 | `docs/research/spike-results.md` | 待开始 |
| UI 集成方案对比 | `docs/research/ui-integration-options.md` | 待开始 |
| ADR-002 | `docs/adr/ADR-002-ui-integration.md` | 待开始 |
| MVP 范围清单 | `plans/phase-1-mvp.md` | 待开始 |

## 7. Gate G0 退出标准

- [ ] ZCode 与 DSH 均能在本机跑通（Web 优先）
- [ ] UX 基线完成，形成“必须保留 / 可以放弃”的 DSH 交互清单
- [ ] Z1–Z5、D1、D3、X1、X2 均有结论或明确的未决说明
- [ ] ZCode Agent 核心边界清单完成，明确“不可动”文件/包
- [ ] 至少 2 个 UI 集成方式完成加权对比
- [ ] S1–S4（含可选 S5）有通过/失败结论
- [ ] ADR-002 评审通过，锁定实现方式与 MVP 范围
- [ ] 所有 Spike 均未修改 ZCode Agent 核心（如有例外，须有 ADR）

## 8. 过程透明与可控

- 每个任务完成即更新 `progress/status.md`，包含“做了什么 / 结论 / 下一步 / 阻塞”。
- 每个 Spike 的假设、过程、结论写入 `docs/research/spike-results.md`，失败也记录。
- 架构与实现选择一律写 ADR；口头结论不作为推进依据。
- 对 ZCode 核心的任何改动都要独立 ADR，并在提交信息中标注。
- 参考源码版本固定在 `references/LOCK.md`；升级用脚本并复核。
- 每个任务独立提交；G0 通过后打 tag `phase-0-done`。

## 9. 暂缓确认的问题（不阻塞）

以下问题在初版计划中提出，当前暂不要求回答；在 Phase 0.2 体验基线或 Phase 2 排序时按需确认：

1. ZCode 里最常用、最不能放弃的 3 个能力。
2. DSH UI 里最打动你的 3 个交互/信息展示。
3. 日常任务类型：新功能 / 重构 / debug / 代码阅读。
4. 是否需要多模型（含本地模型）与远程开发（SSH/WSL）。
5. 隐私/离线/成本约束。
6. Phase 1 是否只做 Web、不做桌面壳。

当前默认假设：Web 优先；本机单用户；不要求远程开发；模型接入沿用 ZCode 现有配置。
