# Microsoft To Do 本地导入写入安全摘要（M9 C1-R.2 / C1-R.3）

> 日期：2026-12-24 │ 范围：本地显式 `--apply` 幂等写入、导入前备份与事务回滚 / 恢复、源任务 `--prune` 二次确认、绝对时间提醒去重写入、附件引用 warning、脱敏报告边界
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：本轮只交付 M9 C1-R.2（M9.1.3）与 C1-R.3（M9.1.4），不执行真实用户数据 apply（C1-R.4 需用户本机参与）；不读取 `migration/` 真实导出、样本或 token；测试全部使用合成 fixture。上游只读预检安全摘要见 [2026-12-24-security-mstodo-apply-preflight.md](./2026-12-24-security-mstodo-apply-preflight.md)。

## 1. 结论

- **结论：Pass（本地事务写入边界安全审计，audit-depth=deep；含 security-guardian 专项与独立 Review Gate 复核）；真实样本演练（C1-R.4）仍需用户本机显式参与并先备份。**
- audit-depth：`deep`。覆盖写入触发门槛、备份创建与恢复、事务原子性、幂等 / 更新 / `--prune` 二次确认、外键孤儿 fail-closed、所有权与回收站、提醒去重与 warning、附件不下载、报告 / 日志脱敏、无网络 / Graph / 服务端路由、切片规模。
- 独立复核：`security-guardian` 写入边界专项审查与独立 `code-reviewer` Review Gate 均已完成；其 Medium / Low finding（prune 来源范围、备份 `.env` / 根目录、回滚证据、`source_uid`、报告异常路径）已在收尾修正或登记残余风险，见 §3。
- 实现要点：
  - M9.1.3 `scripts/apply-mstodo-import.ts` + `server/services/export/mstodo-apply-execute.ts`：`--apply` 必须显式提供 `--backup` 与 `--database`；先关闭只读快照，再调用 `backupDatabase`（`VACUUM INTO` + manifest，必要时复制附件 / 背景目录）创建备份集；随后打开数据库在单个事务内按 import-map 稳定 ID 幂等 upsert 清单 / 任务 / 步骤 / 标签 / 标签关联 / 提醒；成功或失败均写 `<backup>.report.json`（仅计数 / 警告统计 / 失败原因）。
  - M9.1.4 `shared/migration/microsoft-todo-apply.ts` + `execute`：`reminders.json` 绝对时间提醒按 `isSameReminderSlot` 同任务同时间点去重写入，已有同槽视为 unchanged；非法 / 缺失字段逐项生成 `reminder_invalid` warning 并跳过，重复项生成 `reminder_duplicate` warning 并跳过，不猜测、不写库；`warnings.json` 的 `attachments_deferred` 仅计数 / 警告，不写 `attachments` 表、不下载附件内容。
- 关键安全控制：
  1. **显式写入门槛**：默认 `--dry-run` 只读；`--apply` 缺少显式 `--backup` / `--database` 直接拒绝；`--apply` 与 `--dry-run` 互斥；不新增服务端 upload / Graph 路由；不访问 Graph / 网络 / token。
  2. **备份先行与回滚**：备份目标不得等于源库、不得为 WAL / SHM / journal、不得已存在（含 manifest / attachments / backgrounds / report），父目录必须可写；备份创建在任何写入之前；主写入在单一 SQLite 事务内，任一步失败整体回滚并保留备份；备份集可经既有 `restoreDatabase` 恢复（单测验证恢复到导入前空库）。
  3. **完整性 fail-closed**：预检与事务内均执行 `PRAGMA foreign_key_check`，拒绝孤儿 / 外键损坏；`integrity_check` 与必要表（含 `reminders` / `reminder_fires`）检查；跨用户 / 回收站实体拒绝；步骤归属冲突拒绝；标签唯一名冲突触发回滚（单测验证已插入清单也被回滚）。
  4. **备份配置完整**：备份使用仓库根目录解析 `.env` / 环境变量中的 `ATTACHMENTS_DIR` 与 `LIST_BACKGROUNDS_DIR`，避免从非项目根目录调用或仅配置 `.env` 时漏备附件 / 背景；
  5. **幂等与最小写入**：基于快照与共享比较函数判断 unchanged，未变化实体不执行 UPDATE；重复运行 create 0 / unchanged N；源变更只 update；任务标签关联仅在变化时重写；重复执行不会重复插入提醒。
  6. **源任务清理可审计**：import-map 中源消失的映射任务默认保留并在计划 / 报告中说明；`--prune` 仅配合 `--apply` 且缺少 `--confirm-prune` 直接拒绝；导入任务写入 `source_uid` 来源标识，清理时要求映射与 `source_uid` 一致；带确认时仅软删除当前用户任务（写 `deleted_at`、提升 version、清理 pending / failed 提醒投递）；映射指向他人任务或来源标识不一致时拒绝清理。
  7. **隐私与脱敏**：报告 JSON 仅含计数、警告统计、备份路径与截断至 300 字符的失败原因，不含任务标题 / 备注 / 警告原文；CLI 日志同样只输出计数行；测试断言日志与报告不含合成任务标题 / 备注；损坏 JSON 不回显片段；报告以临时文件 + rename 原子写入且权限 0600。
  8. **切片规模**：新增非测试源码约 530 行（`shared` +69 / `service` +80 / `executor` 236 / `CLI` +145），文件 4 源码 + 指南 + 2 测试，满足单条目 ≤10 文件 / ≤800 行新增。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 写入门槛 | `--apply` 需显式 `--backup` / `--database`；与 `--dry-run` 互斥；`--prune` 需 `--confirm-prune`；`--confirm-prune` 单独使用拒绝 | CLI 单测 `缺少数据库 / --apply ...` 与 prune 单测 |
| 备份与恢复 | 备份集在写入前创建且 manifest 计数为导入前；`.env` / 环境变量附件与背景目录被纳入；`restoreDatabase` 可恢复到导入前状态；备份 / 报告不含任务内容 | CLI 单测 `导入前备份集可恢复...`；`resolveBackupStorageDirs` 代码审阅 |
| 事务回滚 | 标签唯一名冲突时清单回滚；全部实体写入后 prune 校验失败回滚清单 / 标签 / 任务 / 步骤 / 提醒，且他人任务不受影响；失败报告 `rolled_back` 与备份保留 | CLI 单测 `写入失败时事务整体回滚...`、`全部实体写入后 prune 校验失败可整体回滚...`；独立探针（reminders INSERT 失败） |
| 幂等 / update | 首次 apply create；重复 apply create 0 / unchanged N；源标题变更只 update 且未变化任务 version 不变；再次重复仍 unchanged | CLI 单测 `--apply 先备份后写入...`；纯模块单测 |
| 外键 / 完整性 | 预检与事务内 `PRAGMA foreign_key_check`；孤儿任务 fail-closed 拒绝且不产备份 | CLI 单测 `损坏数据库外键 / 孤儿引用...` |
| 所有权 / 回收站 | `--owner` ID / 邮箱解析；跨用户列表 / 任务 / 步骤 / 标签与软删除拒绝；`--prune` 跨用户映射与来源标识不一致拒绝；pending / failed 提醒投递清理且 sent 保留 | CLI 单测 `--prune 拒绝跨用户映射与来源标识不一致...`、`--prune 清理 pending / failed 提醒投递并保留 sent`；纯模块步骤冲突单测 |
| 提醒语义 | 绝对时间 ISO UTC / `['webpush']` / 非负整数 escalate 校验；非法字段 warning 跳过；同任务同时间点 `isSameReminderSlot` 去重；已有同槽 unchanged；重复运行不重复插入 | 纯模块单测 + CLI 单测（`warnings.sqlite` / 幂等 apply） |
| 附件引用 | `attachments_deferred` 只计入 skip / warning；不写 `attachments` 表、不下载文件；报告 `attachmentsDownloaded=0` | CLI 单测核对 `attachments` / `reminder_fires` 计数；guide §4.3 |
| 隐私 / 报告 | 成功与失败日志 / 报告均不含合成标题 / 备注；报告仅计数、警告统计、路径、失败原因 | CLI 单测断言日志 / report JSON；源码扫描无 fetch / Graph / token |
| 回滚 / 中断边界 | 事务失败自动回滚；中断后可用备份 `pnpm db:restore`；备份目录已存在 / sidecar / report 冲突拒绝 | 备份目标单测 + 恢复单测；guide §4.3 |
| 质量门与规模 | `pnpm check` 全绿；非测试新增 ≤800 行 / 文件 ≤10 | 见 §4 与 `artifacts/.../controls.txt` |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `server/services/export/mstodo-apply-execute.ts` 写入原子性 | 失败 / 冲突不留下半成品，备份可恢复 | 全部写入在单个 TypeORM / SQLite 事务内；唯一标签名冲突注入失败后清单 / 任务 / 步骤 / 提醒均回到 0；备份可恢复导入前状态 | 单测 `写入失败时事务整体回滚...`、`导入前备份集可恢复...` | 保持；C1-R.4 真实演练仍需先 dry-run 再 apply | fixed / verified |
| `server/services/export/mstodo-apply.ts` 外键 / 孤儿 | 损坏数据库 / 孤儿引用不得被内连接漏读后误判 create | 预检与事务内均执行 `PRAGMA foreign_key_check`，孤儿任务被拒绝且不创建备份 | CLI 单测 `损坏数据库外键 / 孤儿引用...` | 保持；后续 schema 变更时同步维护必要表清单 | fixed / verified |
| `shared/migration/microsoft-todo-apply.ts` 提醒非法项 | 按 C1-R.3 约定：非法 / 缺失字段写 warning 不猜测，不静默丢弃 / 不阻断有效项 | 逐项 `reminder_invalid` / `reminder_duplicate` warning 并跳过；有效提醒按 `isSameReminderSlot` 去重；`reminders.json` 非数组仍 fail-closed | 纯模块与 CLI 单测；与 M9.1.4 验收一致 | 保持；若后续需要严格模式可另行显式开关 | verified（行为按规划更新） |
| `scripts/apply-mstodo-import.ts` 写入门槛 | 不自动写生产库、不因未知参数误写 | `--apply` 需显式 `--backup` 与 `--database` 且与 `--dry-run` 互斥；`--prune` 需 `--confirm-prune`；dry-run 仍文件级只读 | CLI 单测与源码扫描 | 保持；C1-R.4 由用户本机参与 | fixed / verified |
| `scripts/apply-mstodo-import.ts` 报告 / 日志隐私 | 报告与日志不含任务标题 / 备注 / 警告原文 | 报告仅计数、警告统计、备份路径与失败原因；日志仅计数行；测试断言不含合成内容；SQLite 失败消息不含任务内容 | CLI 单测断言；`warnings` 原文未写入报告 | 保持；后续新增字段需复核脱敏 | fixed / verified |
| `scripts/apply-mstodo-import.ts` 报告写入 / 连接清理异常 | 提交后清理失败或报告写入失败不得误报回滚；报告原子写入 | 事务成功后先标记提交再单独销毁连接，destroy 失败仅告警；成功后报告写入失败提示「已写入数据库，但报告写入失败」；回滚报告写入失败输出次级错误；报告临时文件 + rename、0600 | 代码审阅与测试常规路径；独立 reviewer 复核 | 保持；报告写入失败注入路径未单测（记录残余风险） | fixed / verified（注入边界未单测） |
| `docs/plan/todo.md` / `docs/guides/microsoft-todo-migration.md` | 文档与实现一致、进度只在 Review Pass 后回填 | 指南 §4.3 / §9 与 todo M9.1.1–M9.1.4 已同步（含 M9.1.4 取代 M9.1.1 旧口径）；进度回填 4 / 10；旧审计摘要交叉引用新摘要 | `lint:md` / `docs:links` / `plan:check` / `audit:docs:check` 通过；独立 Review Gate 复核 | 保持；C1-R.4 需用户参与后再更新验收 | fixed / verified |
| import-map 额外映射 / prune 范围 | `--prune` 不得仅凭手工追加映射删除非本次导入任务 | 原实现仅校验 owner，未校验来源标识；安全审查 F-1 Medium | security-guardian 报告 F-1；新增 `source_uid` 校验与单测 | 导入任务写入 `source_uid`；prune 要求 `source_uid` 与映射源键一致，否则 fail-closed；普通增量旧任务待更新后补齐 | fixed / verified |
| 备份根目录 / `.env` | 从非项目根目录或仅写 `.env` 配置附件 / 背景时备份仍完整 | 原 `backupDatabase` 传 `process.cwd()` 且未加载 `.env`；安全审查 F-2 Medium | security-guardian 报告 F-2 | 移除 cwd 覆盖；从环境变量 / 仓库根 `.env` 解析 `ATTACHMENTS_DIR` / `LIST_BACKGROUNDS_DIR` 传入备份 | fixed / verified（代码审阅） |

## 4. 关键实测值

- 定向测试：`pnpm exec vitest run tests/unit/migration/microsoft-todo-apply.spec.ts tests/unit/scripts/apply-mstodo-import.spec.ts` → 2 文件 / 23 测试通过（覆盖幂等 / update / 未变不写 / 失败事务回滚 / 备份恢复 / `--prune` 二次确认 / 提醒 warning 与去重 / 附件不写库 / 孤儿外键拒绝 / 日志与报告脱敏）。
- 全量质量门：`pnpm check` 退出码 0（102 文件 / 605 单测通过；integration 2 文件 / 9 测试；build、smoke、lint/css/md/typecheck、ai/deploy/i18n/api-errors、文档 / 规划门禁全通过）。
- 文档门禁：`pnpm audit:docs:check` 通过（含本摘要）；`pnpm docs:links:check` 通过；`pnpm plan:check` 0 例外；`git diff --check` 通过。
- 只读回归：既有 dry-run WAL / DELETE 哈希 / mtime / sidecar 不变测试仍通过。
- 源码扫描：写入代码无 `fetch` / Graph / token 导入；无新增服务端路由 / 运行时依赖。

## 5. 未覆盖边界与残余风险

- **真实数据演练未执行**：C1-R.4 需用户本机对自有导入包执行 dry-run → apply → 核对 → 重跑幂等 → 回滚，仓库仅记录脱敏计数与结论；本轮未读取 / 验证真实导出、样本或 token。
- 备份不预估磁盘空间；大数据量 `VACUUM INTO` 耗时与磁盘占用由用户本机观察；如备份目录位于同盘需预留空间。
- 进程被强杀（SIGKILL）时 SQLite 事务由 journal / WAL 恢复，但可能在备份目录留下 partial 状态；备份仍在，可用 `pnpm db:restore` 恢复；报告可能缺失或为失败态。
- 备份创建后到事务开启之间若有其他进程写入，备份与写入窗口存在竞态；`--apply` 绕过 `change_log` 直接写实体，前端增量 pull 看不到导入实体，正式演练应停止应用 / 短暂停写并在导入后刷新或全量快照。
- Apply 使用 TypeORM 初始化会切换到 WAL 模式并产生 / 消费 sidecar；这是写入路径的预期行为，dry-run 仍保持文件级只读。
- 提醒写入 `reminders` 行后依赖服务端 tick 物化 `reminder_fires`；导入本身不立即发送；超出 30 天窗口的提醒按现有物化策略等待进入窗口。
- 附件内容下载、运行时 delta / 双向同步、应用内 OAuth 按钮仍不在范围；`groups` 仍 fail-closed 拒绝。
- 源任务 `--prune` 为软删除（可恢复），清理 pending / failed 提醒投递但不删除提醒行；`sending` 状态投递与 tick 并发时可能仍投递，需停写窗口规避；用户可在回收站恢复任务后由 tick 重新物化。
- 既有同槽提醒一律 unchanged：本地 `enabled` / `channels` / `escalateAfterSeconds` 不被覆盖；源提醒时间变化会新增提醒，旧槽不自动删除。
- 强杀后权限 0700 的 dry-run 临时 DB 副本或备份 `.tmp-*` 可能残留；既有 `restoreDatabase` 仍信任 manifest 中的附件 / 背景目录路径（F-8，非本轮新增），后续运维加固时统一处理。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-24-mstodo-apply-write/`（`tests.txt`、`help.txt`、`controls.txt`）。
- 代码：`shared/migration/microsoft-todo-apply.ts`、`server/services/export/mstodo-apply.ts`、`server/services/export/mstodo-apply-execute.ts`、`scripts/apply-mstodo-import.ts`。
- 测试：`tests/unit/migration/microsoft-todo-apply.spec.ts`、`tests/unit/scripts/apply-mstodo-import.spec.ts`。
- 文档：`docs/guides/microsoft-todo-migration.md` §4.3、`docs/plan/todo.md` M9.1.3 / M9.1.4。
- 审查记录：`artifacts/review-gate/2026-12-24-m9-c1r23.md`（gitignored，独立 code-reviewer 写入）。
