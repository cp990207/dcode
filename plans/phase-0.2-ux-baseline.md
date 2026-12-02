# Phase 0.2：双系统体验基线执行清单

> 状态：待执行
> 时间盒：1–2 天
> 前置：`references/LOCK.md` 中的版本已就位；`scripts/check-env.sh` 通过（允许版本提示）

## 1. 准备

### 1.1 工具链

本机 Node 24.18.0 / pnpm 11.7.0，上游 ZCode 要求 Node 24.14.0 / pnpm 10.33.2。执行前先读各仓库的 `mise.toml`、`.nvmrc`、`package.json#packageManager`，在**当前 shell 会话**内锁定版本，避免全局升级：

```bash
# 示例：仅当前会话生效
corepack prepare pnpm@10.33.2 --activate
# 若使用 mise：
# mise use node@24.14.0
```

### 1.2 记录环境

在开始体验前，记录：

- 操作系统、Git、Node、pnpm 版本
- ZCode / DSH 的 commit（见 `references/LOCK.md`）
- 实际使用的启动命令与端口

## 2. 跑通 DSH

```bash
cd references/dsh
pnpm install
pnpm run build
pnpm dsh web
```

默认地址：`http://127.0.0.1:3080`（以终端输出为准）。

记录：

- [ ] 安装耗时、构建耗时
- [ ] 启动命令、端口、是否需要额外配置
- [ ] 首次会话是否正常
- [ ] 报错与解决（写入 `experience/log.md`）

## 3. 跑通 ZCode

按 `references/zcode/README.md` 执行；Web 优先：

```bash
cd references/zcode
pnpm bootstrap
pnpm dev:web        # 开发模式：前端 5173 + 后端 3030
```

备选：按 README 构建 CLI 发行包，使用 `zcode --web`。

记录：

- [ ] 安装/构建耗时
- [ ] Web 访问地址
- [ ] 是否需要模型配置（provider / API key），配置放在本地，不入库
- [ ] 首次会话是否正常
- [ ] 报错与解决（写入 `experience/log.md`）

## 4. 统一体验任务

两个系统用同一组任务，避免“拿不同任务比较”：

| 编号 | 任务 | 观察重点 |
| --- | --- | --- |
| T1 | 新建会话，问“这个仓库是做什么的” | 首屏、流式输出、引用文件 |
| T2 | 让 Agent 阅读指定文件并总结 | 工具调用展示、参数/结果 |
| T3 | 跨两个文件做一处小修改 | diff 展示、接受/拒绝 |
| T4 | 运行测试并修复一个失败用例 | 命令执行、错误展示、重试 |
| T5 | 触发一次权限审批 | 审批时机、选项、风险说明 |
| T6 | 长任务中途中断/恢复 | 状态、可恢复性、错误态 |

## 5. 记录维度

每个维度分别记录两套系统的表现与偏好：

- 会话时间线：消息分组、折叠、状态、耗时
- 工具调用：参数/结果、错误、重试、并行
- 文件变更：diff 形式、跳转、接受/拒绝
- 审批：触发时机、选项、风险说明
- 计划/待办：生成、更新、完成态
- 上下文：token 用量、压缩提示
- 导航：会话列表、工作区切换、搜索
- 异常：断流、超时、模型错误、工具失败

截图放 `artifacts/ux-baseline/`，文件命名建议：

```
<system>-<task>-<dimension>.png
# 例：dsh-T3-diff.png / zcode-T5-approval.png
```

## 6. 产出

- `docs/research/ux-baseline.md`（按模板填写）
- `artifacts/ux-baseline/`（截图，gitignore）
- 新踩的坑写入 `experience/log.md`
- 完成后更新 `progress/status.md`

## 7. 停止条件与升级

- 单个系统安装/构建超过 2 小时仍失败：记录到经验库，暂停并评估替代运行方式（发行包 / 桌面端）。
- 模型不可用：先确认 ZCode 的 provider 配置；DSH 的模型配置单独记录。
- 体验任务无法完成：不要强行比较，标注“未验证”，转入 Phase 0.3 架构研究。

## 8. 透明性要求

- 每一步的实际命令、耗时、报错都记录，不做事后美化。
- 结论必须能追溯到截图或日志。
- 发现与 ADR-001 冲突的事实时，立即记录并评估是否影响决策。
