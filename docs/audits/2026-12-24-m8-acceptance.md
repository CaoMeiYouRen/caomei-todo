# M8 数据迁入与边界收口验收

> 日期：2026-12-24 │ 阶段：M8 │ 范围：[路线图 §12](../design/04-roadmap.md#12-m8-数据迁入与边界收口)
> 正文与提交索引：[M8 归档](../plan/archive/todo-archive-phases-m8.md)。

## 1. 结论

**通过（12 / 12）**：M8.1 5 / 5 + M8.2 7 / 7 全部闭环；M8-A1–A5 均有可复算证据。M8.2.7 已按用户 2026-12-24 确认验收通过：真实个人账号设备码登录 / 只读导出与人工样本核对已完成，样本数 ≥10（不限于 10 条，用户裁定通过）。本验收只记录用户确认结论与既有脱敏统计（清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0），未读取、打印、复制或提交任何真实任务 / 邮件 / token 内容。

- M8.1 M7 遗留收尾（C3，5 / 5）：B42 Docker 发布故障复核与新发布 run 成功；B43 本地安全修复与 CodeQL 复扫关闭；PR #3 合并；issue #1/#2 关闭；Docker secrets 未修改。见 [M8 进度记录](2026-12-20-m8-progress.md) §2。
- M8.2 Microsoft To Do 一次性只读迁入（C1，7 / 7）：CLI 骨架与 raw/输出契约、只读 Graph 导出、字段映射与保真限制、recurrence → RRULE、幂等 import-map / dry-run、测试与迁移文档、真实账号联调与样本核对。本地实现与 Review Gate 见 [M8 进度记录](2026-12-20-m8-progress.md) §3–§4；设备码与进度 / 容错安全摘要见 [设备码安全摘要](2026-12-22-security-mstodo-device-code.md)、[迁移进度与容错安全摘要](2026-12-23-security-mstodo-progress.md)。
- 本阶段未纳入 C2（多端同步与体验强化），未启动 C4–C7；C2 与 D4 / D5 仍为待用户裁定候选，详见下一阶段规划草案。

## 2. 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M8-A1 | C3 本地复核与 PR / issue 只读审查完成；外部动作未被擅自执行 | 本地阶段未 push / 合并 / 关闭；2026-12-20 用户授权 M8.1.5 后 push `1238cea`、合并 PR #3 `dda50ae`、关闭 issue #1/#2、Docker 双架构发布 run `50587346076` 成功、Code Scanning / Dependabot open 0；未修改 Docker secrets | Pass |
| M8-A2 | C1 CLI 骨架、raw 读取 / 输出、dry-run 与 import.json 契约可用 | `pnpm migrate:mstodo` 参数 / raw / `--from-graph` / `--dry-run`；输出 `normalized/import.json`（`exportPackageSchema` 校验）、`normalized/reminders.json`、`warnings.json`、`manifest.json`、`import-map.json`；单测与迁移指南见 [迁移指南](../guides/microsoft-todo-migration.md) | Pass |
| M8-A3 | 字段映射、HTML 备注、提醒、重复规则与保真限制有测试与警告 | `shared/migration/*` 与 `tests/unit/migration/*`、`tests/unit/scripts/migrate-mstodo.spec.ts`；时区 / DST、六种 recurrence pattern、多星期 relative 告警、HTML 净化、不可得项与附件 `attachments_deferred` 警告 | Pass |
| M8-A4 | 重复运行幂等且源变更只标 update；损坏 import-map 拒绝 | 同一 raw 重复运行 create 0 / update 0 / unchanged N；源变更标 update；重复源键跳过并告警；损坏映射版本 / source / 字段类型拒绝；dry-run 不写文件（单测覆盖） | Pass |
| M8-A5 | `pnpm check` 全绿；独立 Review Gate Pass；文档与规划同步 | M8 本地实现与后续进度 / 容错改进均通过 `pnpm check` 与独立 Review Gate；本轮文档 `lint:md` / `docs:links` / `plan:check` / `audit:docs:check` 通过；阶段正文归档并同步 roadmap / backlog / README | Pass |
| M8.2.7 | 真实账号 Entra / Graph 联调与样本核对 | 用户 2026-12-24 确认：真实设备码登录已完成；人工样本核对完成（样本数 ≥10，不限于 10 条），用户裁定验收通过；脱敏计数（2026-12-23 首次真实导出）：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0；未记录 / 传播真实内容或 token | Pass |

## 3. 质量门与 Review Gate 快照

- 2026-12-20 M8 本地实现：`pnpm check` 通过（当时 Vitest 94 文件 / 541 测试，Nuxt + MCP build，smoke 与 integration 2 文件 / 9 测试）；独立 Review Gate 初始 3 轮（Reject×2 → Pass），CodeQL #5–#8 修复后第 4 轮 Reject → 第 5 轮 Pass；记录 `artifacts/review-gate/2026-12-20-m8-execution.md`（gitignored）。
- 2026-12-23 进度 / 容错改进：`pnpm check` 通过（97 文件 / 569 测试）；定向 migration 测试 5 文件 / 45 测试通过；真实命令行首次导出成功（仅计数）；安全摘要 [迁移进度与容错安全摘要](2026-12-23-security-mstodo-progress.md)。
- 2026-12-24 收口：本轮为纯文档 / 规划与验收登记，执行 `pnpm lint:md:check`、`pnpm docs:links:check`、`pnpm plan:check`、`pnpm audit:docs:check`、`git diff --check`；独立 code-reviewer 文档 Review Gate 记录 `artifacts/review-gate/2026-12-24-m8-closure-planning.md`（gitignored）。
- 当前 CI / 安全告警（历史快照见 [M8 进度记录](2026-12-20-m8-progress.md) 与 2026-12-24 依赖安全摘要）：Code Scanning open 0；Dependabot domutils #7 / #8 已 fixed（[2026-12-24 安全审计摘要](2026-12-24-security-domutils.md)）；范围外既有 moderate `semver`（`GHSA-rfgr-cjwv-66j6`）留待另案处理。

## 4. 交付物与边界

- 代码 / 技能：`shared/migration/microsoft-todo*.ts`、`scripts/migrate-mstodo.ts`、相关单测；
- 文档：`docs/guides/microsoft-todo-migration.md`、`docs/audits/2026-12-20-m8-progress.md`、`docs/audits/2026-12-22-security-mstodo-device-code.md`、`docs/audits/2026-12-23-security-mstodo-progress.md`、本验收摘要；
- 已明确边界（非缺陷，留给下阶段）：
  1. `normalized/import.json` 可复用现有 JSON 导入；`normalized/reminders.json` 尚未直接写入应用数据库，`import-map.json` 尚未接入导入执行，需下阶段评估本地 apply / 导入落地；
  2. 附件仅保留元数据 / 引用与 `attachments_deferred` 警告，不下载内容；
  3. 不引入 Graph 运行时依赖，不做运行时 delta / 双向同步，不用 Microsoft 账号登录本应用；
  4. My Day / 分组 / 手动排序 / 共享成员 / 低重要度等不可得项进入 warnings，不静默丢失。

## 5. 隐私与残余风险

- 真实导出与样本仅存在于用户本机 `migration/`（gitignored）；本验收未读取真实文件、未写入任何真实内容 / token；未在仓库、测试或 CI 中使用真实数据。
- 真实账号的网络延迟 / 429 / 5xx 表现以用户本机为准；CLI 不支持断点续传（失败不覆盖旧输出，重跑从头拉取）。
- 导入落地、提醒映射写库与附件下载的决策尚未在本阶段实现；已登记在 [下一阶段规划草案](../plan/drafts/2026-12-24-next-stage-planning.md) 与 Backlog B45。
- 既有环境类验收（真机 / 推送 / ICS / 72h soak / 外部通道）仍留在 Backlog，待 D5 安排。

## 6. 相关文档

- [M8 归档](../plan/archive/todo-archive-phases-m8.md)
- [阶段索引](../plan/roadmap.md) · [待办归档](../plan/todo-archive.md)
- [M8 进度记录](2026-12-20-m8-progress.md) · [设备码安全摘要](2026-12-22-security-mstodo-device-code.md) · [迁移进度与容错安全摘要](2026-12-23-security-mstodo-progress.md)
- [Microsoft To Do 迁入指南](../guides/microsoft-todo-migration.md) · [迁移调研](../design/05-migration-microsoft-todo.md)
- [下一阶段规划草案](../plan/drafts/2026-12-24-next-stage-planning.md) · [Backlog](../plan/backlog.md)
