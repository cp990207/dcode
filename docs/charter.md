# 项目章程（Charter）

## 1. 背景

ZCode 是一个能力完整的 AI 编程工作台（桌面端、Web、CLI/TUI），其 Agent 引擎、工具系统、权限模型和扩展机制经过产品化打磨。DSH（DeepSeek Harness）以“一切皆插件”为核心，Web UI 在交互反馈与信息展示上更符合个人偏好。

本项目 `dcode` 的目标不是重写一个通用产品，而是**为自己造一个日常编码 harness**：保留 ZCode 的能力，采用 DSH 的交互与信息展示思路。

## 2. 已确认的架构方向（2026-12-02）

> 决策记录：[ADR-001](adr/ADR-001-integration-architecture.md)

| 项目 | 结论 |
| --- | --- |
| Agent 底座 | **ZCode Agent 核心**：agent loop、工具、权限、会话、模型接入、上下文管理 |
| UI 基座 | **DSH 风格**：时间线、工具卡、diff、审批、计划、用量 |
| 集成缝 | ZCode 客户端/服务端协议边界，优先不动 Agent 核心 |
| 核心约束 | 对 ZCode Agent 核心的任何修改都必须另立 ADR；默认不改 |
| 实现方式 | fork ZCode 前端 / 新 UI 壳 / DSH Web 客户端适配，Phase 0 用 Spike 决定（ADR-002） |

## 3. 愿景

一个单机、本地优先、可长期自维护的编码工作台：

- 能像 ZCode 一样可靠地完成读码、改码、跑测试、修复问题；
- 能像 DSH 一样把 Agent 的工作过程展示清楚：时间线、工具调用、diff、计划、审批、用量；
- 上游升级时，能以可控成本跟进，而不是被 fork 锁死。

## 4. v1 目标（Must）

| 编号 | 目标 | 说明 |
| --- | --- | --- |
| G1 | Agent 能力沿用 ZCode | 多轮会话、流式输出、文件读写、命令执行、错误恢复 |
| G2 | DSH 风格交互还原 | 工具调用卡片、diff 展示、权限审批、计划/待办、上下文用量 |
| G3 | Web 优先 | 浏览器内可用，本地单机运行，数据落本地 |
| G4 | 可维护 | ZCode 核心与 UI 解耦；参考版本锁定；升级有脚本和回归清单 |

## 5. v1 非目标（Non-goals）

- 多人协作、云端托管、账号体系；
- 插件市场运营、对外开放平台；
- 移动端、全平台安装包；
- 与 ZCode 或 DSH 100% 功能对等；
- 自研模型推理或训练；
- 重写 ZCode 的 Agent 核心。

## 6. 成功标准

1. 能在一个真实仓库中完成“理解需求 → 读代码 → 改代码 → 跑测试 → 修复 → 汇总”的完整闭环。
2. 实现该闭环**不需要修改 ZCode Agent 核心**；UI 可独立迭代。
3. 连续两周作为日常主力使用，无阻断性故障。
4. 工具调用、diff、审批、计划四类信息展示达到 DSH 的清晰度。
5. 上游发生一次版本升级时，1 人日内完成适配验证。

## 7. 约束与假设

- **环境**：Windows 10/11 + Git Bash；Node/TypeScript 生态；本机开发。
- **人力**：单人、业余时间，必须阶段化交付。
- **上游**：ZCode 发布频繁；DSH 处于 developer preview，明确会有破坏性变更；DSH 仅作为 UI 参考/复用来源。
- **许可**：ZCode / zcode-plugins 为 Apache-2.0；DSH / Cordis 为 MIT。借鉴与复制代码需保留版权与许可声明。
- **数据**：本地优先；密钥只放本地环境变量，不入库。
- **核心不变式**：ZCode Agent 核心默认只读；必要变更必须经过独立 ADR。

## 8. 评审节奏

- 每个 Phase 结束设 **Gate**，产出评审材料（文档 + Demo/数据），通过后才进入下一阶段。
- 所有架构级选择记录为 **ADR**（`docs/adr/`），包含背景、候选、决策、后果。
- 每阶段结束打 Git tag（如 `phase-0-done`）；关键决策可打决策 tag。

## 9. 术语

| 术语 | 含义 |
| --- | --- |
| harness | 承载模型、工具、会话与交互的编码智能体外壳 |
| ZCode | Z.ai 的开源 coding agent harness（`zai-org/ZCode`） |
| ZCode Agent 核心 | agent loop、工具系统、权限、会话、模型接入、上下文管理等引擎逻辑 |
| DSH | DeepSeek Harness（`deepseek-ai/deepseek-harness`） |
| Cordis | DSH 依赖的时空可组合插件框架 |
| 集成缝（seam） | 两个系统之间允许替换/适配的边界 |
| Spike | 限时技术验证，用于证伪关键假设 |
| ADR | Architecture Decision Record，架构决策记录 |
