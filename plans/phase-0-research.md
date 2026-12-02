# Phase 0：调研与决策计划

> 状态：进行中（0.1 已完成）
> 目标：在写产品代码前，回答“接哪一层、以谁为底座、MVP 做什么”
> 时间盒：建议 5–8 个工作日（按个人节奏，可拆成多个会话）

## 0. 已确认的方向性决策

| 决策 | 结论 | 来源 |
| --- | --- | --- |
| 集成底座 | 先调研后定，不在 Phase 0 前锁定 | 2026-12-02 评审 |
| 首发平台 | Web 优先 | 同上 |
| 参考源码管理 | 浅克隆 + `.gitignore` + `references/LOCK.md` 锁 commit | 同上 |
| 额外参考仓 | zcode-plugins、cordis | 同上 |

## 1. 任务分解

### 0.1 工作区初始化 ✅（2026-12-02）

- 目录骨架、Git 仓库、参考源码、脚本、文档模板。
- 产物：`references/LOCK.md`、`progress/status.md`。

### 0.2 双系统体验基线（建议 1–2 天）

**目的**：把“喜欢 DSH 的 UI”拆成可执行的需求，而不是模糊偏好。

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

- `docs/research/ux-baseline.md`（差异表 + 偏好结论）
- `artifacts/ux-baseline/`（截图，gitignore）

### 0.3 架构研究（建议 2–3 天）

**ZCode 侧问题**：

1. 前端与后端/Agent 的通信方式：HTTP / WebSocket / stdio / ACP？事件结构？
2. Agent runtime 能否独立运行（headless / server）？入口、配置、生命周期？
3. 工具注册、权限审批、MCP / Skills / Hooks 的扩展点在哪里？
4. 会话存储、上下文压缩、检查点/回滚的数据模型？
5. 前端与业务逻辑的耦合度：替换前端需要改哪些包？
6. UI Plugin / Gen UI 的能力边界：能否承载 DSH 风格的主界面？

**DSH 侧问题**：

1. Cordis 插件图如何组织？`web` / `headless` / `sdk` / `acp` 等 profile 与 bundle 分别包含什么？session、agent loop、工具、UI 各由哪些插件负责？
2. Web UI 的数据来源：JSON-RPC / WebSocket？`SessionEvent` 日志与 `session/event` 广播如何驱动前端？前端 store 是否可替换？
3. 工具调用、审批、diff、计划、用量的数据模型与渲染组件在哪里？
4. 插件扩展点：能否通过自定义 profile + patch 挂载外部 runtime？`sdk` / `acp` profile 能否作为集成入口？
5. 与 ZCode 的能力差异清单（模型接入、工具、远程、沙箱）。

> 已确认的 DSH 事实（来自 `references/dsh/docs/architecture.md`）：agent loop、模型适配器、工具注册表、会话日志均为 Cordis 插件，官方声明“可从配置替换”；运行形态由 profile 组合。这使“DSH 底座 + 外部 runtime”在架构上具备可能性，但仍需 Spike 验证替换成本。

**交叉问题**：

6. 两端事件模型映射与缺口（消息增量、工具调用、审批、diff、用量、错误）。
7. 许可证与第三方依赖：哪些代码可复用、需要哪些声明。

产物：

- `docs/research/zcode-architecture.md`
- `docs/research/dsh-architecture.md`
- `docs/research/event-model-mapping.md`

### 0.4 候选方案与 Spike（建议 2–3 天）

候选方案（详见第 3 节），每个方案给出：核心思路、需要改哪里、工作量、风险、证伪条件。

Spike 清单（详见第 4 节），全部限时，结论只有“通过/不通过/部分通过”。

### 0.5 ADR-001 决策（建议 0.5 天）

- 汇总对比矩阵与 Spike 结论。
- 写 `docs/adr/ADR-001-integration-architecture.md`。
- 评审通过后冻结 MVP 范围（Must/Should/Could）。

## 2. 研究问题清单（按优先级）

| 编号 | 问题 | 影响 | 状态 |
| --- | --- | --- | --- |
| Z1 | ZCode 是否有可外部订阅的结构化事件流 | 决定“协议桥”是否可行 | 待验证 |
| Z2 | ZCode 前端与 Agent 的耦合边界 | 决定“换 UI”成本 | 待验证 |
| Z3 | ZCode 工具/权限/MCP 的扩展点 | 决定能力迁移方式 | 待验证 |
| D1 | DSH Web 前端的数据层可替换性 | 决定“DSH UI + 外部引擎”是否可行 | 待验证 |
| D2 | DSH 插件能否承载外部 Agent runtime | 决定“DSH 底座”是否可行 | 待验证 |
| D3 | DSH 时间线/工具卡/diff 的组件复用成本 | 决定 UI 复用比例 | 待验证 |
| X1 | 两端事件模型缺口 | 决定适配层工作量 | 待验证 |
| X2 | 许可与依赖合规 | 决定可复用范围 | 待验证 |

## 3. 候选架构

### 方案 A：DSH 底座 + ZCode 能力适配

- **思路**：保留 DSH 的插件体系与 Web UI，把 ZCode 的 Agent runtime / 工具 / 模型接入以插件或外部服务方式接入。
- **优点**：UI 与交互天然是 DSH；插件边界清晰；上游 UI 可持续跟进。
- **风险**：ZCode 能力受 DSH 抽象约束；若 DSH 的 agent loop 不可替换，迁移成本可能高于预期。
- **关键验证**：D2、Z1、Z3；以及 DSH 的 `agent loop` / `tool registry` 是否真的能由外部插件替换。
- **证伪信号**：DSH 的 session/agent 插件与 UI 强绑定，外部 runtime 无法提供同等事件；或 ZCode 只能整体运行、无法拆分能力。

### 方案 B：ZCode 底座 + DSH UI 移植

- **思路**：保留 ZCode 的 runtime 与服务端，按 DSH 的信息架构重做前端，复用 DSH 的组件与设计。
- **优点**：能力最完整；ZCode 的权限/工具/会话模型直接可用。
- **风险**：前端工程量大；ZCode 前端可能与其协议深耦合；构建重。
- **关键验证**：Z2、D3。
- **证伪信号**：ZCode 前端无法在不改后端的情况下替换；或 DSH 组件与 Cordis 运行时强绑定、无法独立复用。

### 方案 C：新壳 + 协议桥

- **思路**：独立前端（参考 DSH UI），通过适配层接 ZCode runtime；适配层负责事件映射与命令转发。
- **优点**：解耦最好；未来可替换引擎（ZCode / DSH / 其他）。
- **风险**：协议适配与状态同步工作量大；需要自己维护 UI；审批/中断等控制流复杂。
- **关键验证**：Z1、X1。
- **证伪信号**：ZCode 无稳定结构化事件流；或事件模型缺口大到需要改 ZCode 内核。

### 方案 D：DSH Web 客户端 fork + ZCode CLI 桥接

- **思路**：以 DSH 的 Web 客户端为 UI 基座，替换其数据源为 ZCode CLI（headless / 本地服务），保留 DSH 的展示组件。
- **优点**：UI 还原度最高、工作量介于 A 与 B 之间。
- **风险**：DSH 前端 store 与协议耦合；ZCode CLI 事件不完整；双上游升级。
- **关键验证**：D1、Z1、X1。
- **证伪信号**：DSH 前端数据层无法替换；或 ZCode 事件无法映射到 DSH 的展示模型。

> 说明：A/B/C/D 不是互斥的最终形态，Spike 结果可能导向组合方案（例如 D 作为过渡，长期演进到 C）。

## 4. Spike 计划

| 编号 | 验证内容 | 做法 | 通过标准 | 失败信号 | 时间盒 |
| --- | --- | --- | --- | --- | --- |
| S1 | ZCode 结构化事件流 | 启动 ZCode Web/CLI，抓取一次含工具调用的会话事件 | 能拿到消息增量、工具调用、审批、结果的结构化数据 | 只有渲染后文本或无法外部订阅 | 0.5–1 天 |
| S2 | DSH 前端数据层可替换性 | 定位 web client 的 transport/store，注入 mock 事件 | 不改 UI 组件即可渲染 mock 会话 | UI 与后端协议深度耦合 | 0.5–1 天 |
| S3 | 事件模型映射 | 产出两端事件字段对照表，覆盖 MVP 所需事件 | MVP 事件全部有来源或可派生 | 关键事件（审批/diff）缺失且无法补 | 0.5 天 |
| S4 | DSH UI 组件独立复用 | 在空白页面渲染 DSH 时间线/工具卡组件 | 可独立构建与渲染，许可允许 | 组件依赖 Cordis 运行时无法拆分 | 0.5–1 天 |

Spike 规则：

- 先写“要证伪什么”，再动手；
- 限时，超时即记录“未决”并升级评审；
- 代码放 `artifacts/spikes/`（不入库）或独立临时分支，不污染 `workbench/`。

## 5. 评估维度

| 维度 | 权重 | 说明 |
| --- | --- | --- |
| 能力完整度 | 25% | 能否覆盖日常编码闭环 |
| UI 还原度 | 20% | 时间线、工具卡、diff、审批、计划 |
| 实现工作量 | 20% | 到 MVP 的人日估算 |
| 可维护性 / 上游跟进 | 15% | 适配层厚度、升级成本 |
| 技术风险 | 10% | 关键假设是否已验证 |
| 许可合规 | 5% | 复用代码的许可与声明 |
| Windows 兼容 | 5% | 构建、路径、原生依赖 |

评分 1–5 分，加权后形成对比矩阵，写入 ADR-001。

## 6. 交付物清单

| 交付物 | 路径 | 状态 |
| --- | --- | --- |
| 体验基线差异表 | `docs/research/ux-baseline.md` | 待开始 |
| ZCode 架构笔记 | `docs/research/zcode-architecture.md` | 待开始 |
| DSH 架构笔记 | `docs/research/dsh-architecture.md` | 待开始 |
| 事件模型映射 | `docs/research/event-model-mapping.md` | 待开始 |
| Spike 结论 | `docs/research/spike-results.md` | 待开始 |
| 方案对比矩阵 | `docs/research/integration-options.md` | 待开始 |
| ADR-001 | `docs/adr/ADR-001-integration-architecture.md` | 待开始 |
| MVP 范围清单 | `plans/phase-1-mvp.md` | 待开始 |

## 7. Gate G0 退出标准

- [ ] ZCode 与 DSH 均能在本机跑通（Web 优先）
- [ ] 体验基线完成，形成“必须保留 / 可以放弃”的交互清单
- [ ] Z1–Z3、D1–D3、X1–X2 均有结论或明确的未决说明
- [ ] 至少 2 个候选方案完成加权对比
- [ ] S1–S4 有通过/失败结论
- [ ] ADR-001 评审通过，锁定底座与集成缝
- [ ] Phase 1 MVP 范围（Must/Should/Could）确认

## 8. 需要你确认的问题（评审时回答）

1. ZCode 里你最常用、最不能放弃的 3 个能力是什么？
2. DSH 的 UI 里最打动你的 3 个交互/信息展示是什么？（例如时间线、工具卡、diff、审批、计划面板、用量）
3. 你的日常任务以哪类为主：新功能 / 重构 / debug / 代码阅读？
4. 是否需要多模型（含本地模型）与远程开发（SSH/WSL）？
5. 对隐私/离线/成本有没有硬约束？
6. 是否接受 Phase 1 只做 Web、不做桌面壳？

这些答案会影响 Phase 1 的垂直切片选型和 Phase 2 的优先级排序。
