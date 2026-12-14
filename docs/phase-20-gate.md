# Phase 20 Gate：会话面板、上下文洞察与任务摘要

> 日期：2026-12-14
> 分支：`phase/20-session-insights`
> 状态：**PASS**

## 交付范围

- DSH 参考更新至 `bb6cdc38265d`；运行时核对为 `0.3.0-rc.1`。
- 复刻官方 Session Panel 外壳、环境区、子 Agent activity、顶部 island 与 TodoDock。
- 复刻 `dsh-context@0.92.0` 的上下文头部、七段组成、20 柱增量图、统计脚注和时间线入口。
- 新增“上下文”标签页：Step/Turn、Total/Delta、总览、请求详情、事件旗标与键盘选择。
- 通过现有 `readSession(existing-only)`、`getContextComposition` 和 `listSessionSubagents` 读取数据；ZCode 核心、V4 schema、Server API 零修改。

## 验收结果

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 差异空白 | `git diff --check` | PASS，验收前后均 exit 0 |
| UI 单测 | `pnpm --filter @dcode/ui test` | PASS，63 文件 / 453 测试 |
| 类型检查 | `pnpm --filter @dcode/ui exec tsc -p tsconfig.json --noEmit` | PASS |
| Lint | `pnpm exec oxlint apps/dcode-ui/src` | PASS，0 error / 10 个既有 warning |
| 核心边界 | `bash scripts/verify-core-boundary.sh` | PASS，核心源码与参考快照一致 |
| UX E2E | `bash scripts/e2e-ux.sh` | PASS |
| Smoke | `bash scripts/e2e-smoke.sh` | PASS，500 轮性能 60fps |
| 视觉基线 | `bash scripts/e2e-visual.sh` | PASS，80 张 |
| 参考完整性 | `bash scripts/verify-references.sh` | PASS，参考源码未被修改 |
| 版本清单 | `workbench/.work/zcode/apps/dcode-ui/dist/version.json` | 发布构建为 `0.16.0` |

## 独立验收

全新独立验证者 `phase20-independent-verifier` 亲自执行上述命令，并额外检查空态测试、测试文件删除、断言弱化和 skip/only/todo，返回：

```json
{
  "passed": true,
  "reason": "全部验收命令真实执行通过，63 个测试文件/453 项单测、类型检查、Lint、核心边界、UX、60fps 冒烟与 80 张视觉基线均符合预期，未发现跳过用例或放宽断言。"
}
```

验证者 evidence 包含每条真实 command、exitCode 和输出末尾摘要；无测试文件被删除，变更仅新增/加强断言。

## 已知边界

- 七段上下文组成是估算值：系统/工具/技能来自 `getContextComposition`，消息子类别按持久文本字符占比分配，并缩放到当前 provider 用量。
- 增量图使用持久 `step-finish` 的真实 input/output/cache；最近 200 条消息不足 20 柱时按实际数量渲染，不补造历史。
- “命令”统计 Bash/Pwsh 等工具调用数，不等于 DSH 的 shell 子命令数；“技能”统计显式 Skill 工具加载数。
- `readSession` 只在面板/标签页打开或显式重试时读取，不在流式期间轮询；冷会话使用 `existing-only`，失败时显示可重试错误。
- Windows `tar` 跳过无关符号链接示例 `apps/desktop/.env.linux.example`，参考完整性校验通过。

## 产物

- 调研：[session-insights-2026-12-14.md](research/session-insights-2026-12-14.md)
- 计划：[phase-20-session-insights.md](../plans/phase-20-session-insights.md)
- UI 规格：[session-insights-spec.md](../workbench/apps/dcode-ui/docs/session-insights-spec.md)
- 真实会话截图：`artifacts/e2e/phase2-smoke.png`
- 视觉基线：`docs/visual-baseline.json`（80 张）

## 0.16.0 桌面发布

- 源码提交：`e711fa3`；UI/桌面版本：`0.16.0`；`version.json` 的 `gitDirty=false`。
- ZIP：207,143,049 bytes；NSIS：163,084,335 bytes；portable：211,340,315 bytes；win-unpacked 与 SHA-256 manifest 已发布到根目录 `release/`。
- 桌面七项回归 **7/7 PASS**；win-unpacked `total=2900ms`，portable `extraction=9988ms total=3439ms`，均 `connected=true`、`workspace-restart=persisted`。
- 打包成品 E2E PASS：真实 `release/win-unpacked/dcode.exe` 中完成发送消息、打开洞察浮层、进入时间线、固定请求详情与关于页版本检查；证据在 `artifacts/release-0.16.0/`。
- 发布回归期间发现 Electron 在输出 `DCODE_SMOKE_OK` 后偶发退出滞留。烟测脚本增加 10 秒优雅退出宽限和进程树清理，所有结果断言不变；正常退出仍由 lifecycle 用例验证。最终版七项回归连续通过。
