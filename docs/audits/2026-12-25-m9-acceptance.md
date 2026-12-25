# M9 导入落地与多端体验收尾验收

> 日期：2026-12-25 │ 阶段：M9 │ 范围：[路线图 §13](../design/04-roadmap.md#13-m9-导入落地与多端体验收尾)
> 正文与提交索引：[M9 归档](../plan/archive/todo-archive-phases-m9.md) · [M9 路线图与阶段索引](../plan/roadmap.md)

## 1. 结论

**通过（10 / 10）**：M9.1 5 / 5 + M9.2 3 / 3 + M9.3 2 / 2 全部收口并归档。

- **M9.1.1–M9.1.4（C1-R.1–R.3）**：本地预检 / 显式 `--apply` 幂等写入 / 备份先行 / 事务回滚 / 脱敏报告、提醒同槽去重与附件引用 warning 已由仓库代码、合成 fixture 单测、安全摘要与独立 Review Gate 验证；见 [C1-R 写入安全摘要](2026-12-24-security-mstodo-apply-write.md)、[迁移指南 §4.3](../guides/microsoft-todo-migration.md#43-本地导入预检与显式-applym9-c1-r1r3)。
- **M9.1.5 / C1-R.4（真实样本本地演练）**：依据**用户 2026-12-25 明确确认：真实样本本地导入演练已在本机完成并可用**，M9.1.5 标记完成并随 M9 收口。**仓库 / AI 本轮未读取真实导入包、任务、邮件或 token，未独立复核真实计数、备份 / 回滚细节或幂等重跑次数，也未复算导入后任务 / 提醒 / 附件数量；本验收不编造任何脱敏计数或未见的验证步骤。** 真实演练步骤、备份目录、计数核对与回滚 / 幂等重跑细节以用户本机操作为准；残余验证边界见 §4。
- **M9.2.1–M9.2.3（C2）**：双端同步矩阵、SSE 断连重连 / cursor 410 snapshot / outbox 24h 面板 / 冲突保留重试、PWA 安装更新提示、移动亮暗布局与性能基线已完成并有真实 Chromium 证据；见 [C2 UI / 移动审计摘要](2026-12-24-ui-c2-sync-mobile.md)、[同步恢复安全摘要](2026-12-24-security-sync-recovery.md)。
- **M9.3.1–M9.3.2（U1）**：B44 固定 seed 边界生成器与 B41 设置页主题 hydration 修复 + B24 AI 验收视觉基线完成（B13 继续留 Backlog）；见 [U1 UI 审计摘要](2026-12-24-ui-u1.md)、[B44 安全摘要](2026-12-24-security-boundary-fixture.md)。

## 2. 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M9-A1 | C1-R.1 本地 apply CLI 预检 / dry-run / 备份预检 / 损坏 map 拒绝完成并过安全审计与 Review Gate | C1-R 安全摘要（audit-depth=deep）、26 项定向合成 fixture 单测、独立 Review Gate 记录（gitignored） | Pass（仓库证据） |
| M9-A2 | C1-R.2 幂等 apply / 回滚 / 报告与 C1-R.3 提醒去重 / 附件引用 warning 完成 | 技术证据见 C1-R 安全摘要、迁移指南 §4.3；合成 fixture 单测与事务 / 备份恢复 / prune / 提醒 warning 测试 | Pass（仓库证据） |
| M9-A3 | C1-R.4 真实本机演练由用户参与并验收 | **用户 2026-12-25 明确确认本机真实导入已完成并可用**；仓库 / AI 未读取真实导入包 / 任务 / 邮件 / token，未独立复核真实计数、备份 / 回滚细节或幂等重跑次数，未记录 / 编造脱敏计数 | Pass（用户确认；仓库未独立复核细节） |
| M9-A4 | C2 双端同步 / 离线 / 冲突 / 恢复 / PWA 体验矩阵通过且性能基线不倒退 | C2 UI / 安全摘要、真实 Chromium 11 passed（含 setup / 回归）、`pnpm check` 103 文件 / 615 单测、`pnpm test:visual` 5 passed、性能基线记录 | Pass |
| M9-A5 | U1 B44 生成器与选定 UI 小包完成；`pnpm check` 全绿、Review Gate Pass、文档同步 | B44 4 单测 + 导入验证、B41 8 格 / B24 16 格真实 Chromium 证据、U1 安全 / UI 摘要、独立 Review Gate Pass | Pass |

## 3. 质量门与 Review Gate 快照

- 2026-12-24 M9 实现阶段：C1-R.2/R.3、C2、U1 均通过各自独立 code-reviewer Review Gate 与安全 / UI 审计摘要；全量 `pnpm check`（103 文件 / 615 单测、integration 2 文件 / 9 测试、build、smoke、lint / type / api-errors / i18n / docs / plan）通过；真实 Chromium 组合 E2E 11 passed、既有 offline 用例 3 passed、`pnpm test:visual` 5 passed；性能基线桌面 / 移动 1000 条滚动 p95 77.6 / 87.1ms、完成操作 p95 55.4ms（预算 300ms）。
- 2026-12-25 M9 收口：本轮为纯文档 / 规划归档（不改运行代码 / 依赖 / 数据库 / 真实数据）；执行 `pnpm lint:md:check`、`pnpm docs:links:check`、`pnpm plan:check`、`pnpm audit:docs:check`、`git diff --check` 均通过；同时全量 `pnpm check` 通过（103 文件 / 616 单测、integration 2 文件 / 9 测试、build / smoke 与全部门禁）。独立 code-reviewer 文档 Review Gate 记录 `artifacts/review-gate/2026-12-25-m9-closure.md`（gitignored）。
- CI / 发布：最新代码提交 `54591e8` 的 Test / E2E / CodeQL success，`b24c767` 的 Publish Docker Image success；未触发 Release / 自动发布。本收口文档提交后按用户本轮明确授权推送并监控 CI。

## 4. 验收边界与残余风险

- **C1-R.4 用户确认边界**：M9.1.5 的完成依据是用户 2026-12-25 的本机确认（真实样本导入已完成并可用），不是仓库自动化或 AI 独立复核；未记录真实计数、备份路径、回滚演练结果或幂等重跑次数，后续如需正式审计需由用户在本机按 [迁移指南](../guides/microsoft-todo-migration.md) §4.4 另行记录脱敏统计 / 结果。
- **数据隐私红线**：本轮未读取、打印、复制或提交 `migration/` 真实导出、样本、任务 / 邮件内容或 token；所有自动化测试仅使用合成 fixture。
- **未授权候选**：C4–C7 仍为 [下一阶段规划草案](../plan/drafts/2026-12-24-next-stage-planning.md) 中的未授权候选，未登记、未启动；B13（en-US 长文案）、B03 / B15 / B17 / B18 / B19 / B25 / B27 等真机 / 环境类仍留 [Backlog](../plan/backlog.md)，不随 M9 归档擅自上收或删除；D4 保持 SQLite 单实例默认，D5 环境验收留 Backlog。
- **技术残余**：SSE 单实例内存事件总线、`change_log` 90 天自动清理、真机 / iOS 安全区 / 真实软键盘 / 触摸惯性、附件内容下载等均未在 M9 内实现；已分别登记 Backlog / C6 / C5 后续评估。

## 5. 相关文档

- [M9 归档](../plan/archive/todo-archive-phases-m9.md) · [阶段索引](../plan/roadmap.md) · [待办归档](../plan/todo-archive.md)
- [C1-R 写入安全摘要](2026-12-24-security-mstodo-apply-write.md) · [C2 UI / 移动审计摘要](2026-12-24-ui-c2-sync-mobile.md) · [同步恢复安全摘要](2026-12-24-security-sync-recovery.md) · [U1 UI 审计摘要](2026-12-24-ui-u1.md) · [B44 安全摘要](2026-12-24-security-boundary-fixture.md)
- [Microsoft To Do 迁入指南](../guides/microsoft-todo-migration.md) · [下一阶段规划草案](../plan/drafts/2026-12-24-next-stage-planning.md) · [Backlog](../plan/backlog.md)
