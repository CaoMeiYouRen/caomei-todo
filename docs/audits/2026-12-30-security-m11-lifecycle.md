# M11 本地数据生命周期与备份恢复安全摘要（K8.1 / K8.2 / K8.3）

> 日期：2026-12-30 │ 范围：备份 / 恢复（独立 `AVATARS_DIR` / `ARTIFACTS_DIR`、权限与回滚）、维护者 CLI `files.skipped` 告警、`change_log` 90 天保留清理、提醒投递记录分页。
> 审计依据：[审计规范 §3](../standards/audit.md) · 项目覆盖 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：全部验证使用合成 SQLite fixture、临时目录与临时服务；未读取真实 `.env` / 用户数据 / secret；未 push / 发布。

## 1. 结论

- **结论：Pass**（0 blocker / 0 high）。
- **security-guardian**：独立专项审计（deep）覆盖备份 / 恢复、`files.skipped`、`change_log` 清理、410 契约、分页权限与参数校验，结论 Pass；4 项 warning 中 W1（空字符串目录解析）已修复，W2/W3/W4 已文档化为残余边界。原始记录见 `artifacts/security/2026-12-30-m11-lifecycle/security-review.md`。
- **code-reviewer**：批 1（K8.1，提交 `148cbf9`）Pass（deep，0 blocker）；批 2（K8.2，提交 `cad71ce` + `75ceab6`）R1 规划载体修复后 R2 / R3 Pass（deep）；批 3（K8.3 / B26）R1 仅因 UI V3 证据缺失 Reject，补齐 UI 审计与最终 E2E 后 R2 Pass（deep）。
- 关键实现：
  - 备份：`backupDatabase` 新增独立 `AVATARS_DIR` / `ARTIFACTS_DIR` sidecar 备份与 manifest 可选字段（旧 manifest 兼容、默认嵌套头像不重复复制）；备份数据库 / manifest 0600、数据目录 0700，`chmod` 失败 fail-closed 并清理临时产物；目录选项空字符串统一回退默认。
  - 恢复：校验 manifest 文件数 / 目录与恢复库计数，换入失败回滚旧目标；`--force` 将旧目标与已声明 sidecar 移入 `.bak-*`；`files.skipped > 0` 告警并返回退出码 2。
  - `change_log`：按 `CHANGE_LOG_RETENTION_DAYS`（默认 90、最短 7、上限 3650、非法回退 90）分批 `LIMIT` 单事务清理 `at < cutoff` 行；幂等、`truncated` 精确探测、失败回滚并仅告警；写 `audit_log`（`change_log_purge`）；新增 `idx_change_log_at` migration；不新增服务端 cursor，过期 cursor 仍 410 → snapshot。
  - 投递记录：`GET /api/reminders/deliveries?page=&limit=` 返回 `{ items, page, limit, total, hasMore }`；Zod 校验（默认 1 / 20，最大 50，非法 400）；单条 `UNION ALL` 合并 `reminder_fires`（`visibleListSql` 过滤）与当前用户 `reminder_test_logs`，按 `at DESC, source ASC, id DESC` 稳定排序并 SQL 级 LIMIT / OFFSET；跨用户隔离单测通过。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`deep`（备份 / 恢复、文件权限、物理清理、用户可见 API 与分页边界）。
- 测试环境：合成 SQLite fixture（内存 / 临时目录）、临时服务与 Chromium；未触碰真实数据 / 凭据。

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 备份权限与 fail-closed | DB / manifest 0600、目录 0700；chmod 失败注入无半成品 | `cleanup-backup.spec.ts`、`restore-database.spec.ts` |
| 备份 / 恢复目录与兼容 | 独立 avatars / artifacts、默认嵌套不重复、旧 manifest 兼容、目标冲突 `--force` `.bak-*`、文件数不一致拒绝 | `restore-database.spec.ts`（10+ 用例）、`cleanup-backup.spec.ts` |
| 清理告警 | `files.skipped > 0` 退出码 2 + 告警 + 保留备份；独立产出物目录进入备份 | `user-maintenance-cleanup.spec.ts` |
| `change_log` 保留清理 | 过期 / 边界 / 保留期内行、配置上下限、分批事务回滚、幂等、`truncated` 边界、tick 失败不阻塞投递、审计日志、410 回归、at 索引 | `change-log-retention.spec.ts`（7 用例）、`sync-service.spec.ts`、`tick.spec.ts` |
| 投递记录分页与权限 | 双来源合并排序、跨页不重不漏、空页 / 默认 / 上限、非法参数 400、跨用户隔离、`visibleListSql` 过滤 | `test-reminder.spec.ts`、`settings.spec.ts` E2E |
| 敏感信息 / 日志 | 错误仅返回固定分页错误文案；无密钥 / 真实数据；清理与审计日志仅计数 | 单测与安全专项 |
| 文档 / 规划同步 | 备份 / 维护者 CLI / 部署 / 架构 / 规范索引 / todo / backlog / roadmap / 04-roadmap | 文档门禁与 Review Gate |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | `scripts/backup-database.mjs` 目录解析 | 空字符串目录选项回退 env / 默认，不能解析为项目根 | 初版 `artifactsDir` / `avatarsDir` 空串回退遗漏，`attachmentsDir` / `backgroundsDir` 对称问题 | 安全审计 W1；批 1 Review W1 | 统一 `resolveSourceDir` 并补空串回归测试 | fixed / verified |
| S2 | `change_log` 清理索引 | 清理按 `at` 过滤应避免整表扫描 | 初版无 `at` 索引 | 批 3 首轮 Review W1 | 新增 `idx_change_log_at` migration（`75ceab6`）与索引断言 | fixed / verified |
| S3 | `change_log` `truncated` 判定 | 恰好删满 maxBatches 且无剩余不得误报 | 初版按 `lastAffected >= batchSize` 误报 | 批 3 首轮 Review W2 | 达到上限后事务内 `SELECT 1 ... LIMIT 1` 探测 + 边界测试 | fixed / verified |
| S4 | 分页深页内存放大 / 并发一致性 | 深页不得把 `offset + limit` 拉入内存 | 初版双源各取 `offset + limit` 后合并 | 批 3 Review RG-W03 / S01 | 改单条 `UNION ALL` + SQL `LIMIT/OFFSET`、单条 COUNT | fixed / verified |
| S5 | 分页权限隔离回归 | 单元测试必须覆盖他人数据不可见 | 初版仅 `user-1` | 批 3 Review RG-W04 | 新增 user-2 列表 / fire / test log 隔离双向断言 | fixed / verified |
| S6 | 恢复 manifest sidecar 路径信任 / 旧 manifest `--force` / 非 POSIX 权限 | 记录边界并 fail-closed | 沿用既有信任边界；旧 manifest 不清理目标已有 avatars/artifacts；Windows chmod 仅只读属性 | 安全审计 W2/W3/W4 | 在 `docs/design/13-backup-restore.md` §4 记录限制与人工核对前置 | verified（文档化残余） |
| S7 | 投递记录 `title` 本地化 | en-US 下测试投递标题应本地化 | 服务端固定中文「测试提醒」，en-US 显示 `Test · 测试提醒` | UI 审计未覆盖边界 | 登记为既有非本轮问题，留待后续本地化 | deferred（非阻塞） |

## 4. 关键实测值

- `pnpm check` exit 0（`/tmp/opencode/m11-check-final.log`；含 lint / css / md / typecheck / 单测 / build / smoke / integration）。
- 定向单测：`change-log-retention` 7 用例、`test-reminder`、`restore-database`、`cleanup-backup`、`user-maintenance-cleanup`、`tick`、`sync-service` 均通过。
- 真实 Chromium E2E：`tests/e2e/settings.spec.ts` 5 passed（`/tmp/opencode/m11-e2e-final.log`）；UI 专项矩阵 100 格通过（[UI 摘要](./2026-12-30-ui-m11-deliveries-pagination.md)）。
- 提交：`148cbf9`（K8.1）、`cad71ce` + `75ceab6`（K8.2）、`a07eb92`（K8.3 / B26）；规划 `9e89ddf` / `bab45f4`；架构 `f901dce`。

## 5. 未覆盖边界与残余风险

- 未做真实停机恢复演练、Windows ACL / 文件占用、WAL 并发备份压测；未在 Windows 实测 `chmod` 语义；跨机器恢复仍归 B15 / K3（未授权）。
- 物理清理仍只删 `task_artifacts` 数据库行，不自动删除 `ARTIFACTS_DIR` 产出物文件；独立目录已纳入备份但磁盘文件需人工清理（已写入维护者指南）。
- 恢复直接信任本地备份 manifest 的绝对目录路径；后续可增加“位于备份集同目录且后缀匹配”的校验。
- 投递记录 offset 分页在跨页并发写入时可能重复 / 漏项（前端 `source:id` 去重）；投递记录为展示用途，接受最终一致性。
- `change_log` 清理默认单次 tick 最多 100 批 × 1000 行，达到上限返回 `truncated: true` 并留待后续 tick 继续；未做大表性能压测。
- 未读取或写入真实 `.env` / secret；未 push / 发布 / 触发 workflow。
- UI 审计登记的非阻塞残余：SSR 首帧加载态瞬态警告 UI-W01（deferred）、发送测试后重置刷新无 loading 反馈 UI-S02（deferred）、768 触摸按钮高度继承 caomei-ui 基线 UI-S04（deferred）。

## 6. 证据路径

- 安全专项记录：`artifacts/security/2026-12-30-m11-lifecycle/security-review.md`。
- Review Gate 记录（会话输出；未写入 gitignored 文件）：批 1 Pass、批 2 R2/R3 Pass、批 3 R2 Pass；日志 `/tmp/opencode/m11-check-final.log`、`/tmp/opencode/m11-e2e-final.log`。
- UI 审计摘要：[2026-12-30-ui-m11-deliveries-pagination.md](./2026-12-30-ui-m11-deliveries-pagination.md)；原始证据 `artifacts/ui/m11-settings-deliveries/`。
- 代码：`scripts/backup-database.mjs`、`scripts/restore-database.mjs`、`scripts/user-maintenance.ts`、`server/services/sync/change-log.ts`、`server/services/reminders/tick.ts`、`server/database/migrations/add-change-log-at-index.ts`、`server/services/reminders/test.ts`、`server/api/reminders/deliveries.get.ts`、`components/settings-notifications.vue`。
- 测试：`tests/unit/scripts/restore-database.spec.ts`、`tests/unit/attachments/cleanup-backup.spec.ts`、`tests/unit/scripts/user-maintenance-cleanup.spec.ts`、`tests/unit/sync/change-log-retention.spec.ts`、`tests/unit/reminders/test-reminder.spec.ts`、`tests/e2e/settings.spec.ts`。
- 文档：`docs/design/13-backup-restore.md`、`docs/guides/user-maintenance.md`、`docs/guides/deployment.md`、`docs/design/02-architecture.md`、`docs/standards/planning.md`、`docs/standards/index.md`。
