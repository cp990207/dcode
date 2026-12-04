# Phase 10 交接单：输入、模型与启动体验

> 状态：工程完成，等待合并 `main` 与 tag `p10-done` / `phase-10-done` / `v0.10.0`。
> 分支：`phase/10-ergonomics`（tag `p10-start`）。
> Gate：[docs/phase-10-gate.md](../docs/phase-10-gate.md)；计划：[plans/phase-10-ergonomics.md](../plans/phase-10-ergonomics.md)；审计：[docs/research/uiux-ergonomics-2026-12.md](../docs/research/uiux-ergonomics-2026-12.md)。

## 1. 交付内容

### 输入区 `/` 命令面板

- 纯逻辑：`workbench/apps/dcode-ui/src/app/composerCommands.ts`
  - `detectSlashTrigger`：词边界、URL/`//` 排除；
  - `buildComposerCommandGroups`：命令/技能/智能体合并去重；
  - `filterComposerCommandGroups`：多词 AND、名称前缀优先；
  - `insertComposerCommand`：替换 token、保留前后文本与光标；
  - `shouldSubmitOnEnter`：IME 与面板打开时阻止发送。
- 面板：`app/ComposerCommandMenu.tsx` + `styles-composer-menu.css`
  - 输入区上方锚定，最大 360px；分组标题、空态、加载态、footer 提示；
  - `role=listbox` + textarea `aria-activedescendant`；mousedown 选中不抢焦点。
- 数据：`zcode/connection.ts`
  - `readWorkspacePresentation` 取内置命令；`workspace-config` 增量补充；
  - `loadCommands` / `loadSkills` / `loadSubagents`；
  - `useZCodeSession` 在 connected 后后台并行加载，`composerCatalogLoading` 汇总。

### Provider 常用模板

- `zcode/providerPresets.ts`：10 张卡片（Kimi 3 / MiniMax 2 / GLM 4 / DeepSeek 1），套餐/API 徽标、协议、模型数。
- `zcode/providers.ts`：`buildNewProviderConfig` 继承模板 `access.type` 与 `apiKeyManagementUrl`。
- `app/SettingsPanel.tsx`：常用卡片 + “全部模板”折叠；选中后展示端点。

### 连接降噪与人体工学

- `zcode/connectionStatus.ts` + `app/useDelayedFlag.ts`：
  - initial connecting 1.2s 内不显示；connected 仅状态点；reconnecting/error/closed 显示。
- `connection.ts`：`loadModels`、命令目录改为 connected 后后台加载。
- `app/scrollFollow.ts` + `ChatView`：24px 跟随阈值、回到底部按钮、会话切换恢复跟随。
- `Composer`：IME 安全 Enter；输入框 1–8 行自适应。

## 2. 验证命令

```bash
bash scripts/build-dcode-ui.sh
cd workbench/.work/zcode && pnpm --filter @dcode/ui test
cd ../.. && bash scripts/e2e-smoke.sh
bash scripts/e2e-ux.sh
bash scripts/e2e-resilience.sh
bash scripts/e2e-visual.sh
bash scripts/test-startup.sh
bash scripts/test-data-tools.sh
bash scripts/verify-core-boundary.sh
bash scripts/build-desktop.sh && bash scripts/test-desktop.sh
bash scripts/doctor.sh --deep
```

结果：300 单测；smoke/UX/韧性 PASS；视觉 52；桌面 4/4；启动 5 组；数据 5 组；边界 PASS；doctor 20 OK / 0 WARN / 0 FAIL（提交后重建）。

## 3. 已知问题与后续

- `workspace-config` 在无 live session 时可能是空种子；当前以内置命令的 `readWorkspacePresentation` 为主来源。
- `@` 文件/会话补全未实现；占位符已移除相关承诺。
- 命令目录不逐会话刷新；如需会话级差异，下一阶段加按 session 刷新。
- 桌面专项脚本已改为按 UI 版本查找 portable，避免版本升级后误测旧包。
- G4 时间门控仍为 2026-12-17；Phase 10 不改变 G4 结论。

## 4. 收口步骤

1. 最终回归（见上）。
2. Gate 自评分与限制确认。
3. `progress/status.md`、`plans/roadmap.md`、`AGENTS.md`、`README.md`、`docs/status-report.md` 更新。
4. 提交 `feat(p10): ...`；合并 `main`（`--no-ff`）。
5. 打 annotated tag：`p10-done`、`phase-10-done`、`v0.10.0`。
6. 重建 UI 后 `doctor --deep` 复核 20 OK。
