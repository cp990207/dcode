# 运行手册（Runbook）

## 1. 前置条件

- Windows 10/11 + Git Bash
- 本地 Node 24.23.0（`scripts/setup-toolchain.sh`）
- 已安装 ZCode（用于复用 `zcode-runtime-host.exe`）
- 参考源码已拉取（`references/LOCK.md`）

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
bash scripts/build-dcode-ui.sh
```

## 3. 日常启动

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

`$ZCODE_DATA_BASE_DIR/.zcode/v2/provider_config.json`

默认数据目录：`workbench/.work/zcode-data`。本地 mock 示例：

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

步骤：

1. 停止 dcode；
2. 编辑 `workbench/.work/zcode-data/.zcode/v2/provider_config.json`；
3. `bash scripts/start-dcode.sh` 重新启动（Registry 只在启动时刷新）；
4. 在模型下拉中选择对应 Provider/模型，发送一条消息验证。

注意：

- API Key 只保存在 gitignored 的数据目录，不要提交或粘贴到文档。
- 使用自定义端点/自建模型时，才需要显式写 `api`、`personalModelIds` 与 `providerModelRules`（参考上面的 mock 示例）。
- 实机验证记录：`docs/research/provider-config-verification.md`（DeepSeek 读取、写入+审批、UI 展示）。

## 5. 数据与备份

- 会话、配置、Provider：`workbench/.work/zcode-data/.zcode/`
- 备份：停止 dcode 后复制整个 `zcode-data` 目录。
- 恢复：把备份目录放回原位，再启动。

## 6. 升级参考版本

```bash
bash scripts/update-references.sh
# 重新复制工作副本（保留旧副本以便回滚）
mv workbench/.work/zcode workbench/.work/zcode.bak
cp -r references/zcode workbench/.work/zcode
# 重新安装/构建
...
bash scripts/build-dcode-ui.sh
```

回归清单：

- 连接、建会话、发消息
- 工具卡、审批、diff
- 会话列表与切换
- 刷新恢复

自动化回归：

```bash
cd workbench/.work/zcode && pnpm --filter @dcode/ui test   # 单元测试
bash scripts/e2e-smoke.sh                                  # 跨进程功能/性能冒烟
bash scripts/e2e-visual.sh                                 # 视觉基线对比（差异则非 0）
bash scripts/verify-core-boundary.sh                       # 工作副本核心边界校验
bash scripts/test-core-boundary.sh                         # 边界校验脚本自测
```

核心边界校验说明见 [core-boundary.md](core-boundary.md)：参考清单中的核心源文件必须逐文件哈希一致；仅允许 `apps/dcode-ui`、`pnpm-workspace.yaml` 一行和 `pnpm-lock.yaml` 的 UI 依赖解析差异。

`e2e-visual.sh` 启动隔离 Server（18031）与静态夹具，截取 light/dark × 1280/768 的对话、面板、Diff、大 diff、命令面板共 24 张，与 `docs/visual-baseline.json` 的 SHA-256 对比；有意修改视觉后运行 `bash scripts/e2e-visual.sh --update` 更新基线。详见 [视觉基线](visual-baseline.md)。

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

## 8. 当前限制

- DeepSeek 官方 API 已实机验证；其他 Provider、自定义端点与错误分支未验证。
- MCP 完整工具清单接口未暴露，能力页只展示实际发生过的调用。
- Provider UI 覆盖内置模板；任意自建模型清单仍走 `provider_config.json`。
- 长会话采用消息折叠 + `content-visibility`，未引入虚拟滚动；超大展开消息仍是显式高成本操作。
- 视觉基线 SHA-256 与机器/字体相关，跨 OS/浏览器需重新生成（`e2e-visual.sh --update`）。
- 窄屏只做 ≤900px 抽屉与 ≤640 顶栏收窄，无触控手势。
- 会话恢复只恢复“上次打开的会话”，没有多窗口/多工作区管理。
