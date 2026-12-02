# 双系统体验基线

> 状态：进行中（DSH 部分已完成，ZCode 部分待补充）
> 执行清单：[plans/phase-0.2-ux-baseline.md](../../plans/phase-0.2-ux-baseline.md)

## 1. 环境与版本

| 项目 | 值 |
| --- | --- |
| 日期 | 2026-12-02 |
| 操作系统 | Windows 11 10.0.26200 x64 |
| Node / pnpm | 本地 Node 24.23.0；corepack 按仓库切换 pnpm |
| DSH 运行方式 | npm 包 `@deepseek-ai/dsh@0.2.2-rc.5`（源码快照 commit 见 `references/LOCK.md`） |
| DSH 地址 | `http://127.0.0.1:3080/?token=...`（token 每次启动生成） |
| DSH 数据目录 | `.tools/dsh-home`（临时测试目录） |
| DSH 模型 | 本地 mock LLM（`references/dsh/packages/test-support/llm-mock-server`，端口 8000），provider id `mock`，模型 `mock-model` |
| ZCode 版本 | 待补充（源码 commit 见 `references/LOCK.md`） |

### 启动记录（DSH）

```bash
source .tools/activate.sh
export PATH="$HOME/AppData/Local/npm-cache/_npx/63d4cff42d507497/node_modules/.bin:$PATH"
export DSH_HOME="D:/开发工具/dcode/.tools/dsh-home"
export MOCK_LLM_API_KEY="mock-key"
dsh web --no-open --port 3080
```

mock provider 通过 `$DSH_HOME/profiles/web/cordis.patch.yml` 注入：

```yaml
- id: llm-pi-ai
  config:
    providers:
      mock:
        apiKeyEnv: MOCK_LLM_API_KEY
        api: anthropic-messages
        baseURL: http://127.0.0.1:8000/v1
        models:
          - id: mock-model
```

> 注意：mock server 的实际请求路径是 `/v1/v1/messages`（baseURL 已含 `/v1`，适配器再拼 `/v1/messages`），mock server 接受任意以 `/v1/messages` 结尾的路径，不影响测试。

## 2. 任务记录

| 任务 | DSH 表现 | 截图 |
| --- | --- | --- |
| T1 新建会话 + 自我介绍 | 对话视图：用户气泡、助手文本流式输出；完成后显示“已完成，用时 1 秒”、复制/赞/踩/分支按钮、用量 52 tok、时间；底部显示 1 轮 1 步、16333 tok/s、52 tok、缓存命中 0%、上下文已用 0% | `dsh-empty.png`、`dsh-chat-success.png` |
| T2 读取文件并总结 | 对话视图**默认不显示工具调用**；切到“轨迹”标签后可见 `read {"file_path":"README.md"}` 行、工具结果、请求 #2（仅工具调用）、请求 #3（总结）。工具参数错误（缺少 `description`）会显示为红色错误文本 | `dsh-tool-read.png`、`dsh-trajectory-tools.png` |
| T3 跨文件修改 | 未测试（mock 未提供 edit 场景） | - |
| T4 跑测试并修复 | 未测试（mock 未提供命令场景） | - |
| T5 权限审批 | 未触发：当前会话为“工作区内修改”，`read`/`pwsh` 均自动执行；审批 UI 需要出工作区或更高风险操作 | - |
| T6 中断/恢复 | 未测试 | - |

### 轨迹视图观察（关键）

DSH 的“轨迹”标签提供了独立的、按时间排列的事件流，而不是把所有信息塞进聊天气泡：

- 顶部工具栏：时长 / 轮次 / 调用 / 子调用 的折叠开关；搜索轨迹。
- 时间线概览：输入/模型/工具三行彩色条，可水平拖动聚焦事件。
- 行类型：系统（初始系统提示词）、上下文（system-reminder、时间、技能列表）、用户、助手、工具、请求。
- 工具行展示：工具名、参数 JSON、结果（截断/可展开）、错误。
- 请求行可展开查看完整请求内容。
- 轮次导航：左侧/顶部可跳转到第 N 轮。

## 3. 维度对比

| 维度 | ZCode 现状 | DSH 现状 | 偏好 | 必须保留？ |
| --- | --- | --- | --- | --- |
| 会话时间线 | 待补充 | 对话与轨迹双视图；轨迹含系统/上下文/请求/工具事件 | DSH 的轨迹视图信息更完整 | 是（轨迹视图） |
| 工具调用展示 | 待补充 | 工具名 + 参数 + 结果/错误；默认折叠在轨迹中 | DSH 的表达清晰 | 是 |
| diff 展示 | 待补充 | 未触发（mock 未产生文件修改） | 待补充 | 待定 |
| 权限审批 | 待补充 | 未触发；工作区内修改自动执行 | 待补充 | 待定 |
| 计划/待办 | 待补充 | 未触发 | 待补充 | 待定 |
| 上下文/用量 | 待补充 | 每轮 tok、缓存命中、上下文百分比、tok/s、轮次/步数 | DSH 信息密度高 | 是 |
| 导航/会话管理 | 待补充 | 左侧会话树、工作区、搜索、视图选项 | 待评估 | 待定 |
| 异常与恢复 | 待补充 | 工具参数错误有红色错误行；断流/超时未测试 | 待补充 | 待定 |

## 4. 结论（DSH 部分）

### 4.1 必须保留

1. **轨迹视图**：系统/上下文/请求/工具事件分开呈现，可折叠、可搜索。
2. **工具卡片**：名称、参数、结果、错误一屏可见，不淹没在自然语言里。
3. **每轮状态与用量**：完成状态、耗时、token、缓存命中、上下文占用、轮次/步数。
4. **对话/轨迹双视图**：默认对话保持清爽，需要细节时切轨迹。

### 4.2 可以放弃

1. 预览版说明弹窗、登录/API Key 强引导（个人使用可改为配置文件）。
2. 复杂的多工作区/账号入口（首版可只保留单工作区）。

### 4.3 新增需求

1. 审批流需要明确的“允许一次/总是/拒绝”与风险说明（当前未触发，需后续验证）。
2. 长会话的轨迹需要虚拟滚动/折叠策略（数据量大时）。

## 5. 对架构的影响

- DSH 的“轨迹”数据模型与 ZCode V4 的 `ConversationRow` / `pendingInteractions` 有较高映射潜力：ZCode 的 `turnHeader`、`userInput`、`assistantText`、`toolCall`、`subagent` 等行可直接对应。
- 工具调用在 DSH 对话视图默认隐藏、轨迹视图展示；我们的新 UI 可以默认在时间线内联显示工具卡片，或提供“简洁/详细”切换。
- 审批 UI 尚未实测；需在 Phase 0.3/0.4 从 DSH 源码确认组件与交互，并在 ZCode 侧用 `resolveInteraction` 对接。

## 6. 待补充

- ZCode 体验基线（T1–T6）。
- DSH 审批、diff、计划/待办、断流恢复的真实交互。
- 真实模型（非 mock）下的长会话与工具组合。
