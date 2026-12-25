# 运行手册（Runbook）

## 0. 三个最常用问题

| 问题 | 答案 |
| --- | --- |
| 我的会话/配置在哪？ | `workbench/.work/zcode-data/.zcode/`（gitignored，含 Provider Key） |
| 怎么备份/恢复？ | `bash scripts/backup-data.sh` / `bash scripts/restore-data.sh <归档>`；详见第 5 节 |
| 怎么升级上游？ | 先 `bash scripts/rehearse-upgrade.sh`，再按 [升级手册](upgrade-runbook.md) 执行 |
| 桌面端怎么构建/运行？ | `bash scripts/build-desktop.sh`，最终产物发布到根目录 `release/`；详见 [桌面运行手册](desktop-runbook.md) |

## 1. 前置条件

- Windows 10/11 + Git Bash
- 本地 Node 24.23.0（`scripts/setup-toolchain.sh`）
- 已安装 ZCode（用于复用 `zcode-runtime-host.exe`）
- 参考源码已拉取（`references/LOCK.md`）
- 桌面端产物自包含，不要求目标机预装 Node/ZCode；源码构建仍使用 `.tools` 便携 Node 与本机 runtime host

## 2. 首次初始化

```bash
bash scripts/setup-toolchain.sh

# 1) 复制 ZCode 工作副本（不污染 references）
mkdir -p workbench/.work
cp -r references/zcode workbench/.work/zcode

# 2) 安装 ZCode 依赖
cd workbench/.work/zcode
source ../../../.tools/activate.sh
pnpm install --frozen-lockfile

# 3) 构建 Server 与 CLI（Windows 跳过 cmake 的 dev 脚本）
(cd packages/server && pnpm exec tsup)
pnpm --filter "@zcode/cli..." build

# 4) 构建 dcode UI
cd ../../..
bash workbench/scripts/sync-app.sh
# 新增工作区依赖后先更新 lockfile，再执行 frozen 安装。
cd workbench/.work/zcode
pnpm install --lockfile-only
cd ../../..
bash scripts/build-dcode-ui.sh
```

## 3. 日常启动

Windows 下也可以直接双击/运行 `scripts\start-dcode.cmd`（调用 Git Bash）。

启动前先体检：

```bash
bash scripts/doctor.sh          # 18 项检查：工作副本/构建/runtime host/数据目录/端口
bash scripts/doctor.sh --deep   # 额外校验工作副本核心边界（约 30s）
bash scripts/doctor.sh --json   # 机器可读输出
```

启动：

```bash
bash scripts/start-dcode.sh
# 打开 http://127.0.0.1:3030
```

启动后检查：

```bash
bash scripts/healthcheck.sh                    # server-info/UI/version.json/核心版本
bash scripts/healthcheck.sh --json             # 机器可读
bash scripts/healthcheck.sh --workspace D:/path/to/project
```

doctor 的 `[FAIL]` 必须先处理；`[WARN]`（如工作区未提交、UI 未对应当前 HEAD）按需处理。

可通过参数指定 workspace / 端口 / 关闭日志：

```bash
bash scripts/start-dcode.sh D:/path/to/project
bash scripts/start-dcode.sh --port 3031
bash scripts/start-dcode.sh --no-log          # 只输出到终端，不写日志文件
```

运行状态与停止：

```bash
bash scripts/status-dcode.sh                  # 运行清单 + 端口 + 健康检查
bash scripts/stop-dcode.sh                    # 按运行清单/端口停止并释放端口
bash scripts/stop-dcode.sh --force            # 清单与端口 PID 不一致时按端口强制停止
```

日志：

- 默认：`workbench/.work/logs/dcode.log`（gitignored），同时输出到终端；
- 启动时若超过 10MB，轮转为 `dcode.log.1`、`.2`、`.3`（各保留一份）；
- 运行清单：`workbench/.work/run/dcode.json`（pid/port/workspace/data/log/UI/core 版本）；
- 清单里的 PID 是 Windows 监听 PID（不是 Git Bash 的 `$!`），供 `status`/`stop` 与 `taskkill` 使用。

## 4. 模型配置

dcode 沿用 ZCode 的 Provider 配置：

`$DCODE_DATA_DIR/.zcode/v2/provider_config.json`

默认数据目录：`workbench/.work/zcode-data`。启动脚本会把 `DCODE_DATA_DIR` 显式映射为 ZCode 的 `ZCODE_DATA_BASE_DIR`，并清理继承的 ZCode 路径别名。本地 mock 示例：

```json
{
  "schemaVersion": 1,
  "config": {
    "providerOrder": ["mock"],
    "providerConfigRules": {
      "providerRules": [
        {
          "providerId": "mock",
          "providerName": "Mock",
          "enabled": true,
          "config": {
            "group": "standard-personal",
            "visibility": "visible",
            "access": { "type": "api-key", "apiKey": "mock-key" },
            "api": { "type": "anthropic-messages", "baseUrl": "http://127.0.0.1:8000" },
            "personalModelIds": ["mock-model"],
            "modelOrder": ["mock-model"]
          }
        }
      ]
    },
    "modelConfigRules": {
      "providerModelRules": [
        {
          "providerId": "mock",
          "modelId": "mock-model",
          "config": { "enabled": true }
        }
      ],
      "manualProviderModelRules": []
    },
    "defaultModelSelection": { "providerId": "mock", "modelId": "mock-model" }
  }
}
```

### 4.1 真实模型（推荐：内置模板 + API Key）

ZCode 内置 Provider 模板已包含常见供应商的 API 协议、baseURL、模型清单与能力元数据。个人配置只需 `providerId + templateId + API Key`：

```json
{
  "schemaVersion": 1,
  "config": {
    "providerOrder": ["deepseek"],
    "providerConfigRules": {
      "providerRules": [
        {
          "providerId": "deepseek",
          "providerName": "DeepSeek",
          "templateId": "deepseek",
          "enabled": true,
          "config": {
            "group": "standard-personal",
            "access": { "type": "api-key", "apiKey": "<YOUR_API_KEY>" },
            "visibility": "visible"
          }
        }
      ]
    },
    "modelConfigRules": {
      "providerModelRules": [],
      "manualProviderModelRules": []
    },
    "defaultModelSelection": { "providerId": "deepseek", "modelId": "deepseek-v4-pro" }
  }
}
```

可用模板包括 `deepseek`、`anthropic`、`openai`、`moonshot-kimi`、`zai-api`、`qwen-alibaba-model-studio-cn` 等；完整列表见 ZCode 内置配置 `config/provider/zcode-builtin.json`。

步骤（优先用 UI）：

1. 打开设置 → 模型与 Provider → 添加 Provider；
2. 选择常用模板，或“自定义 Provider”填写协议（OpenAI Chat Completions / OpenAI Responses / Anthropic Messages）、Base URL、Key 与模型；
3. 模型级可设置是否支持思考、思考等级/请求映射、上下文窗口与最大输出；
4. 保存后模型下拉自动刷新；可直接“测试”连接，或发送一条消息验证。

仍可手工编辑：停止 dcode → 修改 `provider_config.json` → `bash scripts/start-dcode.sh`（Registry 只在启动时刷新）。

注意：

- API Key 只保存在 gitignored 的数据目录，不要提交或粘贴到文档。
- 使用自定义端点/自建模型时，才需要显式写 `api`、`personalModelIds` 与 `providerModelRules`（参考上面的 mock 示例）。
- 实机验证记录：`docs/research/provider-config-verification.md`（DeepSeek 读取、写入+审批、UI 展示）。

### 4.2 对话网页搜索 Key

桌面端在「设置 → 对话 → 网页搜索」为 DeepSeek 或智谱分别保存独立搜索 API Key。独立 Key 只用于对应厂商的固定官方端点，不用于对话模型，也不写入 Code 的 `provider_config.json`；旧版同厂商 Provider 引用仅在没有独立 Key 时兼容回退。

- 密文文件：`%APPDATA%\dcode\chat\search-credentials.json`（Electron `safeStorage`，Windows DPAPI）；
- 元数据：`%APPDATA%\dcode\chat\settings.json`，只保存服务、默认联网档位、`confirmBeforeSearch`、旧关联与授权状态；
- 联网决策（ADR-014）：`联网 · 自动` 由当前对话模型通过 `web_search` 工具自主决定是否调用 Search API，不用本地关键词规则；`confirmBeforeSearch` 默认 `false`（不弹确认框），开启后才逐次确认模型生成的检索词；`始终` 固定每轮检索，`关闭` 不调用 planner 或搜索 API。客户端直接调用 DeepSeek Search API 的成功检索按厂商标准计费。
- Key 不回显、不回传渲染进程、不写日志；安全存储不可用、文件损坏或解密失败时拒绝搜索并提示重新配置。

备份时注意：`scripts/backup-data.sh` 默认只覆盖 `workbench/.work/zcode-data`，不包含桌面 `%APPDATA%\dcode\chat\`。停止 dcode 后应单独备份整个 `chat\` 目录。DPAPI 密文可能绑定 Windows 用户/机器，恢复到另一用户或机器后若无法解密，需要在设置中重新录入搜索 Key；备份文件仍按敏感数据保护。

## 5. 数据与备份

会话、配置、Provider：`workbench/.work/zcode-data/.zcode/`。

### 5.1 备份

```bash
bash scripts/status-dcode.sh          # 确认未运行；运行中默认拒绝备份
bash scripts/backup-data.sh           # 生成 tar.gz + manifest（逐文件 SHA-256）
bash scripts/backup-data.sh --json    # 机器可读
bash scripts/backup-data.sh --prune 5 # 只保留最近 5 份
```

- 输出目录：`workbench/.work/backups/`（gitignored）；
- 归档：`dcode-data-YYYYMMDD-HHmmssZ.tar.gz`；同名 `.manifest.json` 记录文件数、总大小、归档 SHA-256 与逐文件哈希；
- **备份包含 `provider_config.json`（含 API Key）**：不要上传、不要提交、不要发给他人；备份目录权限按本机私密数据处理；
- 运行中备份默认拒绝（SQLite/WAL 可能不一致）；`--force` 仅用于明确知道风险时。

### 5.2 恢复

```bash
bash scripts/restore-data.sh workbench/.work/backups/dcode-data-YYYYMMDD-HHmmssZ.tar.gz
# 按提示输入 yes，或加 --yes
```

- 恢复前会校验归档 SHA-256、manifest、逐文件哈希与 tar 路径安全；
- 恢复前自动对当前数据做一份 `pre-restore` 备份；
- 当前数据目录改名保留为 `zcode-data.before-restore-<UTC>`，不删除；
- 服务运行中默认拒绝；恢复完成后重新启动：

```bash
bash scripts/start-dcode.sh
bash scripts/healthcheck.sh
```

### 5.3 数据工具自测

```bash
bash scripts/test-data-tools.sh
```

覆盖：备份→修改→恢复往返、损坏归档、缺 manifest、运行中拒绝、`--prune`。

## 6. 升级参考版本

完整步骤、回滚与证据模板：[升级手册](upgrade-runbook.md)。

无网络流水线演练（先用当前锁定版本验证整条链路）：

```bash
bash scripts/rehearse-upgrade.sh              # 完整：安装/构建/单测/e2e
bash scripts/rehearse-upgrade.sh --skip-e2e   # 快速
```

实网升级的高层步骤：

```bash
bash scripts/doctor.sh --deep
bash scripts/backup-data.sh
bash scripts/update-references.sh             # 只更新需要的仓库可加参数，如 zcode
# 按升级手册重建工作副本、安装、构建、回归、记录证据
```

回归清单：

- 连接、建会话、发消息
- 工具卡、审批、diff
- 会话列表与切换
- 刷新恢复

自动化回归：

```bash
cd workbench/.work/zcode && pnpm --filter @dcode/ui test   # 单元测试
bash scripts/e2e-smoke.sh
bash scripts/e2e-ux.sh                                  # UX E2E：工作区/设置/输入/上下文/模型/模式
bash scripts/e2e-visual.sh                                 # 视觉基线对比（差异则非 0）
bash scripts/e2e-resilience.sh                             # 崩溃兜底 + 断线重连 + 会话恢复
bash scripts/test-data-tools.sh                            # 备份/恢复自测
bash scripts/test-startup.sh                               # 启动/日志/status/stop 自测
bash scripts/test-desktop.sh                               # 桌面：staging/生命周期/打包烟测
bash scripts/verify-core-boundary.sh                       # 工作副本核心边界校验
bash scripts/test-core-boundary.sh                         # 边界校验脚本自测
```

核心边界校验说明见 [core-boundary.md](core-boundary.md)：参考清单中的核心源文件必须逐文件哈希一致；仅允许 `apps/dcode-ui`、`pnpm-workspace.yaml` 一行和 `pnpm-lock.yaml` 的 UI 依赖解析差异。

`e2e-visual.sh` 启动隔离 Server（18031）与静态夹具，截取 27 个目标 × 明暗 × 1280/768 共 108 张（对话、面板、Diff、大 diff、命令面板、斜杠命令面板、上下文/模型/模式浮层、计划收起/展开、状态栏，以及聊天首页/线程/来源抽屉），与 `docs/visual-baseline.json` 对比（解码像素 + ±2 AA 容差）；有意修改视觉后运行 `bash scripts/e2e-visual.sh --update` 更新基线。详见 [视觉基线](visual-baseline.md)。

`e2e-smoke.sh` 会启动 mock LLM（18000）与隔离 dcode Server（18030），用本机 Edge/Chrome 验证连接、发送、新建会话、能力页、设置页、上下文面板；并用真实 `Read` 工具调用验证轮次分组。脚本末尾执行 500 轮合成会话性能基准，结果写入 `artifacts/perf/long-session.json`；日志与截图写入 `artifacts/e2e/` 与 `artifacts/perf/`。

## 7. 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `spawn cmake ENOENT` | ZCode dev 脚本要求 cmake/VS | 不要用 `pnpm dev:web`；直接构建 server/CLI |
| `Windows runtime host is missing` | 未设置 runtime host | `ZCODE_RUNTIME_HOST_PATH` 指向已安装 ZCode 的 exe |
| runtime host `win32Error: 193` | CLI 未构建，回退到 tsx shim | `pnpm --filter "@zcode/cli..." build` |
| `project.remote-project-required` | 独立 Server 需要项目归属 | 先 `projectService.saveProject`（dcode UI 已自动处理） |
| 收不到事件帧 | workspace 路径 `/` 与 `\` 不一致 | 统一使用 project rootPath |
| Vite 5174 打不开 | 监听 localhost 而非 127.0.0.1 | 用 `http://localhost:5174` |
| 模型列表为空 | Provider 配置未加载 | 检查 `provider_config.json` 与 mock/模型服务 |
| topbar 显示“重连中 N/8” | WebSocket 断开，客户端指数退避重连 | 等 Server 恢复；超过 8 次转错误，需检查 `status`/日志 |
| 页面出现“前端错误”兜底 | React 渲染异常 | 点“复制诊断”，保存 JSON；重新加载；记录到 `progress/dogfooding.md` |
| 需要反馈问题 | 无现场信息 | 设置页 → 诊断 → 复制/下载 JSON（已脱敏，不含 Key/消息正文） |
| 备份被拒绝 | 服务正在运行/端口被占用 | 先 `bash scripts/stop-dcode.sh`；不要随意 `--force` |

## 8. 当前限制

- DeepSeek 官方 API 已实机验证；其他 Provider、自定义端点与错误分支未验证。
- MCP 完整工具清单接口未暴露，能力页只展示实际发生过的调用。
- Provider UI 已支持模板与自定义端点；仍不支持模型自动发现/显示名/拖拽排序，特殊网关需手工调整思考映射。
- 长会话采用消息折叠 + `content-visibility`，未引入虚拟滚动；超大展开消息仍是显式高成本操作。
- 视觉基线 SHA-256 与机器/字体相关，跨 OS/浏览器需重新生成（`e2e-visual.sh --update`）。
- 窄屏只做 ≤900px 抽屉与 ≤640 顶栏收窄，无触控手势。
- 会话恢复只恢复“上次打开的会话”，没有多窗口/多工作区管理。
