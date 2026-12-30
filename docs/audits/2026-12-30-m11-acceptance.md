# M11 本地数据生命周期与备份恢复补强验收

> 日期：2026-12-30 │ 阶段：M11 │ 范围：[路线图 §15](../design/04-roadmap.md#15-m11-本地数据生命周期与备份恢复补强)
> 正文与提交索引：[M11 归档](../plan/archive/todo-archive-phases-m11.md) · [M11 路线图与阶段索引](../plan/roadmap.md)

## 1. 结论

**通过（4 / 4）**：M11.1 1 / 1 + M11.2 1 / 1 + M11.3 2 / 2 全部收口并归档（授权范围组合 A + B26：K8.1 备份恢复补完 + K8.2 `change_log` 保留清理 + K8.3 / B26 提醒投递记录分页；K3–K7 与环境类候选未授权、未启动）。

- **M11.1.1（K8.1，`148cbf9`）**：`backupDatabase` / `restoreDatabase` 纳入独立 `AVATARS_DIR` / `ARTIFACTS_DIR` sidecar 与 manifest 可选字段（旧 manifest 兼容、默认嵌套头像不重复复制）；备份数据库 / manifest 0600、数据目录 0700 且 `chmod` 失败 fail-closed；恢复校验文件数 / 计数、目标冲突拒绝与 `--force` `.bak-*` 保留、失败回滚；`user:delete --purge` / `--anonymize` 的 `files.skipped > 0` 告警并返回退出码 2；目录空字符串统一回退默认。证据：[备份与本机恢复](../design/13-backup-restore.md)、[维护者 CLI 指南](../guides/user-maintenance.md)、`tests/unit/scripts/restore-database.spec.ts`、`tests/unit/attachments/cleanup-backup.spec.ts`、`tests/unit/scripts/user-maintenance-cleanup.spec.ts`。
- **M11.2.1（K8.2，`cad71ce` + `75ceab6`）**：`CHANGE_LOG_RETENTION_DAYS`（默认 90、最短 7、上限 3650、非法回退 90）按时间清理 `change_log`；分批 `LIMIT` + 单事务 + 失败整体回滚、幂等、`truncated` 精确探测；tick 清理失败只告警不阻塞投递，成功写 `audit_log`（`change_log_purge`）与日志；新增 `idx_change_log_at` migration；不新增服务端 cursor 状态，清理后旧 cursor 仍 410 → snapshot。证据：`tests/unit/sync/change-log-retention.spec.ts`（7 用例）、`tests/unit/sync/sync-service.spec.ts`、`tests/unit/reminders/tick.spec.ts`。
- **M11.3.1 / M11.3.2（K8.3 / B26，`a07eb92`）**：`GET /api/reminders/deliveries?page=&limit=` 返回 `{ items, page, limit, total, hasMore }`；Zod 校验默认 1 / 20、最大 50、非法 400；单条 `UNION ALL` 合并 `reminder_fires`（`visibleListSql` 过滤）与当前用户 `reminder_test_logs` 并按 `at DESC, source ASC, id DESC` 稳定分页；跨用户隔离单测通过；设置页加载更多 / 加载态 / 空态 / 错误态与 zh-CN / en-US 文案完成。证据：`tests/unit/reminders/test-reminder.spec.ts`、`tests/e2e/settings.spec.ts` Chromium 5 passed、[UI 审计摘要](2026-12-30-ui-m11-deliveries-pagination.md)。

## 2. 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M11-A1 | 合成 fixture 覆盖备份 / 恢复自定义目录、旧格式兼容、权限与失败回滚；`files.skipped` 告警测试通过 | `restore-database.spec.ts`（独立头像 / 产出物、默认嵌套、旧 manifest、目标冲突 / `--force`、文件数不一致拒绝）、`cleanup-backup.spec.ts`（0600/0700 权限与 `chmod` / rename 失败注入回滚）、`user-maintenance-cleanup.spec.ts`（skipped 退出码 2 与独立产出物备份）；批 1 Review Gate deep Pass；安全专项 Pass | Pass |
| M11-A2 | `change_log` 清理按时间与配置边界单测通过，tick 失败不阻塞，现有同步 410 / snapshot 回归通过 | `change-log-retention.spec.ts`（过期 / 边界 / 保留期内、配置上下限、分批回滚、幂等、`truncated` 边界、tick 投递不阻塞、清理后 410 / 增量拉取、at 索引）；`sync-service.spec.ts` 410 回归；批 2 R2 / R3 Review Gate deep Pass | Pass |
| M11-A3 | 投递记录分页 API 边界单测与设置页真实 Chromium 验证通过，无重复 / 漏项 / 溢出 / 截断 | `test-reminder.spec.ts`（31 条跨页不重不漏、空页、默认 / 上限、非法参数校验、跨用户隔离）；Chromium `settings.spec.ts` 5 passed；UI 专项审计 Pass（100 格矩阵 `horizontalOverflow=false`、`truncated=false`、114 截图）；批 3 R1 缺 UI 证据 Reject → R2 Pass | Pass |
| M11-A4 | `pnpm check` 与相关 E2E 门禁全绿；文档与规划同步；Review Gate Pass；不自动发布 / 不未经授权 push | 实现阶段 2026-12-30 最终 `pnpm check` exit 0（108 单测文件 / 667 tests、integration 3 文件 / 14 tests、lint / css / md / typecheck / build / smoke / plan / audit / ai 全绿；`artifacts/review-gate/2026-12-30-m11-final-check.log`），收口文档树 `pnpm check` exit 0（`artifacts/review-gate/2026-12-30-m11-closure-check.log`）；本验收、归档与索引同步完成；本任务前未 push，归档提交后按任务授权执行 push 并监控 CI | Pass |

## 3. 质量门与 Review Gate 快照

- 实现阶段质量门：`pnpm check` exit 0（108 单测文件 / 667 tests、integration 3 文件 / 14 tests、build 与 smoke 通过）；`tests/e2e/settings.spec.ts --project=chromium` 5 passed（日志 `artifacts/review-gate/2026-12-30-m11-settings-e2e.log`）。
- 独立 Review Gate（deep + 安全视角）：批 1 K8.1 Pass（0 blocker）；批 2 K8.2 R1 因规划载体同步问题 Reject（代码无 blocker），修复后 R2 / R3 Pass；批 3 K8.3 R1 因缺 UI V3 证据 Reject，补齐 UI 审计与最终 E2E 后 R2 Pass。
- 安全专项：`security-guardian` deep Pass，记录见 [安全摘要](2026-12-30-security-m11-lifecycle.md) 与 `artifacts/security/2026-12-30-m11-lifecycle/security-review.md`；W1 已修复，W2 / W3 / W4 已文档化残余。
- UI 专项：`ui-validator` Pass，[UI 审计摘要](2026-12-30-ui-m11-deliveries-pagination.md)；100 格真实 Chromium 矩阵与 114 张截图留存 `artifacts/ui/m11-settings-deliveries/`；UI-W01 / UI-S02 / UI-S04 登记 deferred / follow-up。
- 迁移与配置：新增 `server/database/migrations/add-change-log-at-index.ts`（`idx_change_log_at`）并注册；`CHANGE_LOG_RETENTION_DAYS` 写入 `.env.example`、`docker-compose.yml` 与部署文档；无新增运行时依赖。
- 收口为纯文档 / 规划归档（不改运行代码 / 依赖 / DB / `AGENTS.md`）；收口文档树 `pnpm check` exit 0（`artifacts/review-gate/2026-12-30-m11-closure-check.log`）与文档门禁通过；独立 code-reviewer 文档 Review Gate 复核记录见 `artifacts/review-gate/2026-12-30-m11-closure.md`（gitignored）。

## 4. 验收边界与残余风险

- **未授权候选保持不动**：K3（跨机备份恢复 / 72h soak）、K4（真机 / 外部凭据）、K5（AI / MCP）、K6（Postgres / 多实例）、K7（管理后台 / 邮件自助）与环境类 B03 / B15 / B17 / B18 / B19 / B25 / B27 留 [Backlog](../plan/backlog.md)，不随 M11 归档启动。
- **备份 / 恢复残余**：未做真实停机恢复演练、Windows ACL / 文件占用与 WAL 并发压测；跨机器恢复仍归 B15 / K3；manifest 绝对路径信任边界与旧 manifest `--force` 不清理目标已有 `avatars/` / `artifacts/` 已记录于 [备份与本机恢复](../design/13-backup-restore.md) §4。
- **清理残余**：物理清理仍只删除 `task_artifacts` 行、不自动删除 `ARTIFACTS_DIR` 产出物文件；`change_log` 单次 tick 最多 100 批 × 1000 行，超出返回 `truncated: true` 待后续 tick；`target` 旧邮箱输出与同 owner 重复背景 key 计数偏差不在本轮范围。
- **分页与 UI 残余**：offset 分页跨页并发写入可能重复 / 漏项（前端按 `source:id` 去重）；测试投递标题仍为固定中文「测试提醒」未本地化；UI 审计 deferred 项（SSR 首帧加载态瞬态 UI-W01、发送测试重载无 loading 反馈 UI-S02、768 触摸按钮高度继承 caomei-ui 基线 UI-S04）留待后续授权；未覆盖 Firefox / WebKit / mobile-chromium 的 settings E2E 与真机 / 屏幕阅读器实测。
- **推送与发布**：归档提交后按用户明确授权普通 push `origin/master` 并监控 CI；`Release` 仅 `workflow_dispatch` 手动触发，本次不触发 release / tag / workflow_dispatch。

## 5. 相关文档

- [M11 归档](../plan/archive/todo-archive-phases-m11.md) · [阶段索引](../plan/roadmap.md) · [待办归档](../plan/todo-archive.md)
- [安全摘要](2026-12-30-security-m11-lifecycle.md) · [UI 审计摘要](2026-12-30-ui-m11-deliveries-pagination.md) · [2026-12-30 规划草案](../plan/drafts/2026-12-30-next-stage-planning.md)
- [备份与本机恢复](../design/13-backup-restore.md) · [维护者 CLI 指南](../guides/user-maintenance.md) · [部署指南](../guides/deployment.md) · [Backlog](../plan/backlog.md)
