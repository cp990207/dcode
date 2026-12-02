# ADR-003：首个真实模型 Provider — DeepSeek 官方 API

- **状态**：接受（已实机验证）
- **日期**：2026-12-02
- **决策者**：caope
- **相关**：[ADR-001](ADR-001-integration-architecture.md)、[ADR-002](ADR-002-ui-integration.md)、[Phase 2 计划](../plans/phase-2-capabilities.md)

## 背景

Phase 0/1 的端到端验证全部使用本地 mock LLM，只能证明协议与 UI 机制，不能证明真实模型的鉴权、流式输出、工具调用和错误处理。P2-0 要求用真实模型完成一次任务并留下证据。

用户提供了 DeepSeek 官方 API Key。ZCode 内置 Provider 模板已包含 `deepseek` 入口（Anthropic Messages 协议、`https://api.deepseek.com/anthropic`、`deepseek-v4-pro` / `deepseek-flash`），无需自定义 baseURL 与模型元数据。

## 决策

1. **首个真实 Provider 使用 DeepSeek 官方 API**，通过 ZCode 内置模板 `deepseek` 接入。
2. **默认模型**：`deepseek-v4-pro`；保留 `deepseek-flash` 作为快速/低成本备选。
3. **配置位置**：`$ZCODE_DATA_BASE_DIR/.zcode/v2/provider_config.json`（默认 `workbench/.work/zcode-data/`），该路径已被 `.gitignore` 覆盖。
4. **密钥边界**：
   - API Key 只写入上述本地配置；
   - 不写入仓库、文档、提交信息、截图、日志；
   - 不提交 `provider_config.json`；
   - 提交前用 `git grep` 检查密钥是否误入版本库。
5. **生效方式**：修改 Provider 配置后重启 ZCode Server，Registry 在启动时刷新。
6. **回滚**：切换前备份 mock 配置为 `provider_config.mock.json`（同一 gitignored 目录），需要时可恢复并重启。

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| DeepSeek 官方 API（模板） | 用户已有 Key；内置模板；配置最少 | 依赖官方服务与网络 | **采用** |
| Anthropic / OpenAI 官方 API | 模板成熟 | 用户未提供 Key | 备选 |
| 自定义 OpenAI 兼容端点 | 灵活 | 需手写 baseURL/模型规则 | 后续按需 |
| 继续 mock | 无成本、稳定 | 无法验证真实行为 | 仅用于回归/离线开发 |

## 后果

- 正面：可以用真实模型验证工具调用、流式输出、审批与用量；配置路径与内置模板得到实证。
- 负面：产生真实 API 费用；受网络、限流、模型行为差异影响；真实输出不可完全复现。
- 风险控制：验证提示保持短小；失败时记录请求错误并回退 mock；密钥泄露时立即在 DeepSeek 控制台轮换。

## 验证

1. 重启后 `modelSelectionService.getView` 返回 `deepseek` 与两个模型，模型能力字段完整。✅
2. 用真实模型完成一次文件读取/工具调用任务，记录会话 ID、工具名、结果摘要与用量。✅
3. 验证写文件审批闭环：真实模型发起 `Write`，`allowOnce` 后文件落盘并可读回。✅
4. 证据写入 `artifacts/real-model/`（gitignored）并在 `docs/status-report.md` 摘要。✅
5. 若出现鉴权/协议/限流错误，记录到 `experience/log.md` 并评估是否需要自定义 Provider 配置。

### 实测结果（2026-12-02）

| 项 | 结果 |
| --- | --- |
| 模型选择 | `deepseek-v4-pro`，reasoningLevel `max` |
| 读取任务 | `Read` README.md → success；助手正确回答第一行；约 9.5s / 221 output tokens |
| 写入任务 | `Write` 创建 `dcode-real-check.txt` → 审批 `allowOnce` accepted → `Read` 确认内容 `DEEPSEEK_OK`；约 13.5s / 350 output tokens |
| UI | 3030 页面显示模型、工具卡、结果、用量（1 轮 / 6 行 / 221 tok / 上下文 3%） |
| 错误 | 无鉴权/协议/限流错误 |

证据：`artifacts/real-model/p2-0-deepseek.log`、`p2-0-deepseek-approval.log`、`ui-observation.txt`。

## 安全备注

- 本 ADR 不记录 Key 明文。
- Key 已在会话中提供给开发 Agent；如会话记录可能外泄，建议在 DeepSeek 控制台轮换后再更新本地配置。
