# 视觉基线（Phase 3）

> 基线清单：[visual-baseline.json](visual-baseline.json)（入库）
> 截图产物：`artifacts/visual/baseline/`、`artifacts/visual/current/`（gitignored）
> 工具：`scripts/e2e-visual.mjs`（Playwright + 隔离 dcode Server）

## 1. 目的

用可重复的截图哈希，及时发现“样式/结构调整”造成的视觉回归。基线只覆盖**确定性夹具**，不包含真实会话/动态时间/环境相关状态。

## 2. 覆盖范围

| 目标 | URL/夹具 | 截图元素 | 主题 | 视口 |
| --- | --- | --- | --- | --- |
| 对话 | `/?visual=1` | `.conversation` | light/dark | 1280×800、768×900 |
| 计划/上下文面板 | `/?panels=1` | `.main` | light/dark | 1280×800、768×900 |
| Diff 统一 | `/?diff=1` | `.diff` | light/dark | 1280×800、768×900 |
| Diff 并排 | `/?diff=1` + 点击“并排” | `.diff` | light/dark | 1280×800、768×900 |
| 大 diff 保护 | `/?diff=large` | `.diff` | light/dark | 1280×800、768×900 |
| 命令面板 | `/` + `Ctrl+K` | `.command-palette` | light/dark | 1280×800、768×900 |

共 24 张。夹具内容固定，不含时间戳、随机数据或真实模型输出。

## 3. 命令

```bash
# 首次或有意修改视觉后更新基线
bash scripts/e2e-visual.sh --update

# 日常/提交前对比（差异时退出码非 0）
bash scripts/e2e-visual.sh
```

脚本会：
1. 启动隔离 Server（18031）与临时数据目录；
2. 依次打开夹具，设置 viewport/theme，等待字体与布局稳定；
3. 关闭动画/过渡/caret；
4. 截取目标元素并写入 `artifacts/visual/{baseline|current}/`；
5. 计算 SHA-256，与 `docs/visual-baseline.json` 对比。

## 4. 稳定性约定

- 夹具数据固定：`src/app/visualFixture.ts`、`panelsFixture.ts`、`diffFixture.ts`；
- 不截图动态会话、流式输出、真实 Provider/MCP 状态；
- 截图前注入 `animation:none; transition:none; caret-color:transparent`；
- 同一机器/浏览器/字体环境下哈希稳定；连续两次运行已验证零差异。

## 5. 更新策略

- 有意的视觉变更：运行 `--update`，人工查看 `artifacts/visual/baseline/` 中变更图，确认后提交 `docs/visual-baseline.json` 与代码；
- 意外差异：先看 `artifacts/visual/current/` 对应图，定位是回归还是夹具/环境变化；
- 跨机器/OS/浏览器：哈希会因字体渲染差异失效，需在目标环境重新生成基线并在 PR/提交说明中注明；
- 当前未做像素级 diff 图（无 pngjs/pixelmatch 依赖）；差异通过“基线图 vs 当前图 + 文件名”人工复核。

## 6. 与 E2E 冒烟的分工

- `scripts/e2e-smoke.sh`：功能/交互/性能，含真实 Write 审批、工具组、Diff 切换、命令面板、布局恢复；
- `scripts/e2e-visual.sh`：确定性的视觉外观回归，不替代功能验证。
