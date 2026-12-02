# 双系统体验基线

> 状态：Phase 0 完成（DSH 与 ZCode 均跑通；审批/diff 交互待 Phase 1 补）
> 执行清单：[plans/phase-0.2-ux-baseline.md](../../plans/phase-0.2-ux-baseline.md)

## 1. 环境与版本

| 项目 | 值 |
| --- | --- |
| 日期 | 2026-12-02 |
| 操作系统 | Windows 11 10.0.26200 x64 |
| Node / pnpm | 本地 Node 24.23.0；corepack 按仓库切换 pnpm |
| DSH 运行方式 | npm 包 `@deepseek-ai/dsh@0.2.2-rc.5`；源码快照 commit 见 `references/LOCK.md` |
| DSH 地址 | `http://127.0.0.1:3080/?token=...` |
| DSH 模型 | 本地 mock LLM（`references/dsh/packages/test-support/llm-mock-server`，端口 8000），provider `mock` / `mock-model` |
| ZCode 运行方式 | 工作副本 `workbench/.work/zcode`：构建 Server + CLI，Vite 前端独立启动 |
| ZCode 地址 | 前端 `http://localhost:5173/`；Server `http://127.0.0.1:3030` |
| ZCode 模型 | 同一 mock LLM（Anthropic Messages），provider `mock` / `mock-model` |

### 1.1 DSH 启动记录

```bash
source .tools/activate.sh
export PATH="$HOME/AppData/Local/npm-cache/_npx/63d4cff42d507497/node_modules/.bin:$PATH"
export DSH_HOME="D:/开发工具/dcode/.tools/dsh-home"
export MOCK_LLM_API_KEY="mock-key"
dsh web --no-open --port 3080
```

mock provider 通过 `$DSH_HOME/profiles/web/cordis.patch.yml` 注入（`llm-pi-ai`，`api: anthropic-messages`，`baseURL: http://127.0.0.1:8000/v1`）。

### 1.2 ZCode 启动记录（关键前置）

```bash
# 1) 工作副本
cp -r references/zcode workbench/.work/zcode
cd workbench/.work/zcode
pnpm install --frozen-lockfile

# 2) 构建 Server 与 CLI（Windows dev 脚本会要求 cmake/VS，绕过）
cd packages/server && pnpm exec tsup
cd ../.. && pnpm --filter "@zcode/cli..." build

# 3) 配置 mock provider
#    $ZCODE_DATA_BASE_DIR/.zcode/v2/provider_config.json
#    provider=mock, api=anthropic-messages, baseUrl=http://127.0.0.1:8000

# 4) 启动 Server（复用已安装 ZCode 的 runtime host）
export ZCODE_SERVER_WORKSPACE="D:/开发工具/dcode/workbench/.work/workspace"
export ZCODE_DATA_BASE_DIR="D:/开发工具/dcode/workbench/.work/zcode-data"
export ZCODE_RUNTIME_HOST_PATH="D:/Program Files/ZCode/resources/tools/runtime-host/zcode-runtime-host.exe"
node packages/server/dist/entry-http.js

# 5) 启动前端
pnpm --filter @zcode/web dev   # http://localhost:5173/
```

> Vite 监听 `localhost`（IPv6），不是 `127.0.0.1`；浏览器用 `localhost:5173`。

## 2. 任务记录

| 任务 | ZCode 表现 | DSH 表现 | 截图 |
| --- | --- | --- | --- |
| T1 新建会话 + 自我介绍 | 深色界面；用户气泡、助手文本；“已工作 1 秒”；复制/编辑/赞/踩/分叉；底部上下文用量 `64 / 200,000`；模型选择 `mock-model` | 浅色界面；用户气泡、助手文本；“已完成，用时 1 秒”；复制/赞/踩/分支；底部 `1 轮 1 步`、tok/s、tok、缓存命中、上下文 0% | `zcode-home.png`、`zcode-session.png`、`dsh-empty.png`、`dsh-chat-success.png` |
| T2 读取文件并总结 | 未在 ZCode UI 中实测；V4 事件流已确认 `toolCall` 行结构 | 对话视图默认隐藏工具；轨迹视图显示 `read`、参数、结果、请求 #N | `dsh-tool-read.png`、`dsh-trajectory-tools.png` |
| T3 跨文件修改 | 未测试 | 未测试 | - |
| T4 跑测试并修复 | 未测试 | 未测试 | - |
| T5 权限审批 | 未触发 | 未触发（工作区内修改自动执行） | - |
| T6 中断/恢复 | 未测试 | 未测试 | - |

### ZCode UI 观察

- 左侧项目/任务树：项目分组、任务列表、新建任务、搜索、筛选。
- 会话顶部：标题、帮助、终端、侧边面板。
- 消息区：用户右侧气泡，助手左侧文本；轮次头“已工作 N 秒”可展开。
- 输入区：模式切换（变更前确认）、上下文、模型、发送。
- 底部/输入区显示上下文用量（`64 / 200,000`）。
- 主题为深色；信息密度低于 DSH 的轨迹视图，工具过程默认隐藏。

### DSH UI 观察（轨迹视图）

- “对话 / 轨迹”双视图；轨迹含系统、上下文、请求、工具、助手行。
- 工具行：名称、参数 JSON、结果、错误。
- 时间线概览：输入/模型/工具三行彩色条，可拖动聚焦。
- 折叠/搜索/轮次导航；底部 tok/s、token、缓存命中、上下文百分比。

## 3. 维度对比

| 维度 | ZCode 现状 | DSH 现状 | 偏好 | 必须保留？ |
| --- | --- | --- | --- | --- |
| 会话时间线 | 对话式，轮次头折叠 | 对话 + 轨迹双视图 | DSH 轨迹信息更完整 | 是（轨迹视图） |
| 工具调用展示 | 默认隐藏过程 | 轨迹中工具行 + 参数/结果/错误 | DSH 更清晰 | 是 |
| diff 展示 | 待实测 | 未触发 | 待定 | 待定 |
| 权限审批 | 待实测 | 未触发 | 待定 | 待定 |
| 计划/待办 | 待实测 | 未触发 | 待定 | 待定 |
| 上下文/用量 | 输入区显示 `64 / 200,000` | tok、缓存、上下文百分比、轮/步 | DSH 更丰富；ZCode 的上下文窗口更直观 | 是（两者结合） |
| 导航/会话管理 | 项目/任务树、搜索、筛选、视图 | 侧边栏工作区/会话、搜索、视图选项 | 各有特点 | 待定 |
| 异常与恢复 | 待实测 | 工具参数错误红色错误行 | 待定 | 待定 |

## 4. 结论

### 4.1 必须保留（DSH UI 的核心价值）

1. **轨迹视图**：系统/上下文/请求/工具事件分开呈现，可折叠、可搜索。
2. **工具卡片**：名称、参数、结果、错误一屏可见，不淹没在自然语言里。
3. **每轮状态与用量**：完成状态、耗时、token、缓存命中、上下文占用、轮次/步数。
4. **对话/轨迹双视图**：默认对话清爽，需要细节时切轨迹。
5. **ZCode 的上下文窗口显示**：`used / max` 直观，值得保留。

### 4.2 可以放弃

1. 预览版说明弹窗、登录/API Key 强引导（个人使用可改为配置文件）。
2. 复杂的多工作区/账号入口（首版可只保留单工作区）。

### 4.3 新增需求

1. 审批流需要“允许一次/总是/拒绝”与风险说明（Phase 1 补）。
2. 长会话轨迹需要虚拟滚动/折叠策略。
3. 上下文用量同时显示绝对值和百分比（结合两家）。

## 5. 对架构的影响

- DSH 的轨迹数据模型与 ZCode V4 的 `ConversationRow` / `pendingInteractions` 高匹配；S1 已拿到真实行样本。
- 新 UI 默认采用“对话 + 轨迹”双视图：对话保持简洁，轨迹展示请求/工具/上下文。
- 工具调用建议在对话中内联可折叠卡片，同时提供轨迹视图。
- 审批 UI 尚未实测，Phase 1 用 `pendingInteractions` + `resolveInteraction` 实现。
