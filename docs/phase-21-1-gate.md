# Phase 21.1 Gate：阻塞交互与授权选择修复

> 日期：2026-12-17
> 状态：回归、打包成品验证与独立验收全部通过（`passed=true`）。

## 验收标准

| 项目 | 命令 / 证据 | 结果 |
| --- | --- | --- |
| UI 单测 | `pnpm --filter @dcode/ui test` | 66 文件 / 480 单测通过 |
| 类型检查 | `pnpm --filter @dcode/ui build` | 通过 |
| Lint | `pnpm exec oxlint apps/dcode-ui/src` | 0 error |
| UX | `node scripts/e2e-ux.mjs` | 完全访问 + Plan 下真实 ExitPlanMode；桌面/390px 按钮可点，批准后继续 |
| smoke | `node scripts/e2e-smoke.mjs` | 500 轮 60fps 通过 |
| 视觉 | `node scripts/e2e-visual.mjs` | 80 张通过 |
| 核心边界 | SHA-256 清单复跑 | 19,356 文件，0 missing，0 unexpected |
| 桌面 | 七项回归 | 7/7 |
| 打包成品 | `node scripts/verify-packaged-interactions.mjs` | `passed=true`，桌面/390px 所有按钮 `hit=true` |
| 产物哈希 | `Get-FileHash` | 与 manifest 一致 |
| 独立验收 | 全新验证者真实复跑 | `passed=true`，evidence 11 条，risks 为空 |

## 产物

- 便携包：`artifacts/phase21-preview-3/dcode-0.16.1-phase21-preview.3-portable.exe`
- SHA-256：`c6f9d088bab1a6e060c41a7cb395c29b652b83fa8ce3e5f50d1a885201e9bd9b`
- 成品验证：`artifacts/phase21-preview-3/packaged-interaction-verification.json`
- 桌面回归：`artifacts/phase21-preview-3/desktop-regression.log`
- 独立验收：`artifacts/phase21-preview-3/independent-verification.json`

## 边界

ZCode 核心、V4 schema、Server API、桌面壳与 `references/` 零修改；根目录 `release/0.16.0` 未覆盖。

## 正式发布

- 本修复随 `0.17.0` 正式发布；annotated tag `v0.17.0` / `phase-22-done` 指向合并提交 `c97b561`。
- 发布范围、产物哈希与最终验收见 [0.17.0 发布说明](release-0.17.0.md)。
