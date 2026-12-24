# Microsoft To Do 本地导入预检安全摘要（M9 C1-R.1）

> 日期：2026-12-24 │ 范围：本地只读导入预检 CLI、导入包 / import-map 校验、预检计划、SQLite 只读访问与备份 / 完整性预检、隐私日志边界
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：本轮只交付 M9 C1-R.1 **只读预检 / dry-run**（拆为 M9.1.1 共享校验/计划与 M9.1.2 只读 DB 预检/CLI 两个原子条目），不执行真实用户数据 apply，不读取 `migration/` 真实导出、样本或 token；测试全部使用合成 fixture。
> 后续状态（2026-12-24）：C1-R.2 / C1-R.3 已接入显式 `--apply`、备份 / 事务回滚、`--prune` 二次确认、提醒去重写入与附件引用 warning，写入边界安全摘要见 [2026-12-24-security-mstodo-apply-write.md](./2026-12-24-security-mstodo-apply-write.md)；本摘要保留为 C1-R.1 只读预检切片的历史审计记录（其中 `--apply` 拒绝与提醒拒绝为当时切片行为）。

## 1. 结论

- **结论：Pass（本地只读预检安全审计，audit-depth=deep）；实际数据写入（C1-R.2）尚未实现，须在进入实际 apply 前再通过安全审查、备份与回滚复验。**
- audit-depth：`deep`。覆盖本地 CLI 输入校验、SQLite 文件级只读（WAL 与 DELETE 模式）、备份目标与完整性预检、所有权 / 回收站 fail-closed、日志隐私白名单、损坏 JSON 防泄露、无 Graph / 网络 / token 依赖、无新增服务端路由、切片规模拆分。
- 实现要点：
  - M9.1.1 `shared/migration/microsoft-todo-apply.ts`：纯校验 / 计划 / 格式化；校验导入包 schema、唯一 ID、引用、非空 groups、import-map 版本 / source / 账号 / 映射一致性 / 重复本地 ID / 空值 / 指纹存在与 16 位十六进制格式、reminders（绝对时间 ISO UTC、`['webpush']`、非负整数 escalate、重复时间点拒绝）、warnings；基于现有 DB 快照生成 lists / tasks / steps / tags 的 create / update / unchanged 与 skip / warning 计划；不含 `node:fs` / `node:path`。
  - M9.1.2 `server/services/export/mstodo-apply.ts` + `scripts/apply-mstodo-import.ts` + `package.json`：现存记录快照、owner 解析（ID / 邮箱大小写不敏感）、完整性预检、只读数据库连接、备份目标预检（非源库 / WAL / SHM / journal / 已存在 / sidecar / 父目录可写）、CLI 参数与显式缺失文件 fail-closed、`--apply` 拒绝。
- 关键安全控制：
  1. **文件级只读**：不再经 TypeORM `createDataSource` 初始化（不执行 `journal_mode=WAL` / `mkdirSync`）；非 WAL 且无 sidecar 数据库直接用 better-sqlite3 `{ readonly: true, fileMustExist: true }`；WAL 或存在 sidecar 时先复制到权限 `0700` 的系统临时目录，以只读打开快照，finally 删除临时目录，源数据库文件字节 / mtime / sidecar 保持不变；合成测试覆盖 WAL 与 DELETE 模式；
  2. **输入 fail-closed**：非法 / 缺字段导入包、重复 ID、断引用、非空 groups、损坏 / 版本 / source / 账号 / 重复映射 / 指纹缺失或非 16 位十六进制 / 与导入包不一致 import-map、非法 / 重复提醒与 warnings 全部拒绝；
  3. **备份预检**：拒绝源库、`-wal` / `-shm` / `-journal`、已存在备份及 sidecar；父路径必须为目录且可写；SQLite `integrity_check=ok` 与必要表检查；
  4. **数据隔离**：`--owner` 仅通过本地 `user` 表解析（邮箱大小写不敏感）；跨用户或软删除（列表 / 任务 / 步骤 / 标签）直接拒绝；步骤归属冲突拒绝；
  5. **隐私**：输出只含计数 / 警告统计 / 跳过原因，不打印任务标题 / 备注；JSON 解析失败只报「JSON 格式无效」不回显片段；测试断言日志不含合成任务内容；源码无 `fetch` / Graph / token 导入。

## 2. audit-depth 与覆盖矩阵

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 输入校验 | 导入包 schema、重复 ID、断引用、groups、import-map 版本 / source / 字段 / 账号 / 映射 / 重复值 / 指纹、reminders / warnings | 全部 fail-closed；纯模块单测 |
| 只读性（文件级） | WAL 合成库（含 sidecar）与 DELETE 合成库 dry-run 前后 DB 哈希 / mtime / sidecar / journal 不变；缺失 DB 不创建文件 | CLI 测试 `dry-run 不改写源数据库`；临时快照仅权限 0700 系统临时目录并清理 |
| 备份预检 | 源库 / WAL / SHM / journal / 已存在目标 / manifest / attachments / backgrounds；父目录不可用；完整性 / 必要表 | 纯/CLI 单测；缺表 DB 测试拒绝且不产备份 |
| 权限 / 数据隔离 | `--owner` ID / 邮箱；跨用户列表；四类软删除记录；步骤归属 | CLI / 纯模块测试 |
| 隐私 / 日志 | 合成标题 / 备注不出现在输出；损坏 JSON 片段不回显；无 token / 网络 | 测试断言与源码扫描 |
| 计划解释性 | create / update / unchanged、skip（提醒 / 附件引用）、warning 统计 | 纯模块与 CLI 测试；已导入 unchanged、DB 修改只 update |
| 失败保护 | 不支持 `--apply`；缺失必填参数 / DB / 用户 / 显式 reminders / warnings / 备份目标冲突 | CLI 测试 |
| 规模与拆分 | C1-R.1 拆为 M9.1.1（共享 426 行）与 M9.1.2（service 289 + CLI 330 行，含指南 / package 非测试新增 <800 行） | `wc -l` 证据与 M9 todo 拆分登记 |
| 质量门 | `pnpm check` 全绿；文档门禁通过 | 见 §4 |

## 3. Findings

| 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `scripts/apply-mstodo-import.ts` dry-run 只读 | dry-run 不改数据库 / 不写数据文件 | 初版 `createDataSource().initialize()` 执行 `journal_mode=WAL`，实测 DELETE 库文件 / mtime 被改写 | 审查实测 + 修复后文件级只读测试（WAL / DELETE） | 改用专用只读 better-sqlite3；WAL / sidecar 源库使用权限 0700 临时快照并在 finally 清理；源文件哈希 / mtime / sidecar 不变测试通过 | fixed / verified（合成 fixture，文件级） |
| `scripts/apply-mstodo-import.ts` JSON 错误 | 损坏 JSON 不回显任务 / 备注片段 | `JSON.parse` 原始 message 可能携带输入片段 | 隐私测试 `SENSITIVE_SYNTHETIC_CONTENT` | 统一输出「JSON 格式无效」，不拼原始 message；测试断言不泄露 | fixed / verified |
| `shared/migration/microsoft-todo-apply.ts` 提醒 / map 校验 | 严格校验 M8 契约、拒绝重复 / 不一致 | 初版 channels 过宽、absoluteAt / escalate 未收紧、未拒绝重复提醒 / 重复本地 ID / 缺指纹 | 新增单测 | 收紧为 `['webpush']` + ISO UTC + 非负整数 escalate；拒绝重复时间点、重复映射值、空值、缺指纹 | fixed / verified |
| `scripts/apply-mstodo-import.ts` 显式缺失 reminders / warnings | 显式路径缺失 fail-closed，默认缺失可跳过 | 初版显式缺失也被静默忽略 | CLI 测试 | 区分显式 / 默认路径；显式缺失报错，默认缺失按 0 处理 | fixed / verified |
| `shared/migration/microsoft-todo-apply.ts` 同构与备份路径 | `shared/` 不依赖 `node:fs` / `node:path` | 初版 `validateBackupTarget` 在 shared 使用 fs/path | 源码扫描 | 移入 `scripts/apply-mstodo-import.ts`；shared 保持纯函数；补 `-journal` 与 sidecar 校验 | fixed / verified |
| `docs/plan/...`、`todo.md`、`backlog.md`、`roadmap.md`、`README.md` | M9 规划载体与草案 / 指南状态一致 | 初版草案仍保留未立项 / 待确认 / 旧 Backlog 表述；指南引用 B45；文档范围 M0–M8 / 容量口径不一致 | `docs:links` / `plan:check` 改写后通过 | 明确草案为已裁定记录；同步 M9 10 原子条目 / 容量 8–16；UI 未选项 B13/B24/B41 保留 Backlog；更新 README / planning / 指南 | fixed / verified |

## 4. 关键实测值

- 定向测试：`pnpm exec vitest run tests/unit/migration/microsoft-todo-apply.spec.ts tests/unit/scripts/apply-mstodo-import.spec.ts` → 2 文件 / 16 测试通过（含 WAL / DELETE 文件哈希 / mtime / sidecar 不变、显式缺失 reminders / warnings、缺表 DB、四类软删除、跨用户、备份 sidecar、损坏 JSON 防泄露）。
- 全量质量门：`pnpm check` 退出码 0（需在最终提交前复跑；见 `artifacts/security/2026-12-24-mstodo-apply-preflight/controls.txt` 最新摘要）。
- 文档门禁：`pnpm audit:docs:check`（28 摘要）、`pnpm docs:links:check`（93 文件）、`pnpm plan:check`（0 例外）、`git diff --check` 通过。
- 只读证据：WAL 与 DELETE 合成库 dry-run 前 / 后 DB 文件 SHA-256、mtime 与 sidecar 检查一致；无备份 / 导入输出文件生成。
- 源码扫描：应用代码无 `fetch` / Graph / token 导入；无新增服务端路由 / 运行时依赖。

## 5. 未覆盖边界与残余风险

- **C1-R.2 实际写入未实现**：本轮不创建真实备份、不写数据库、不处理提醒（R.3）/ 附件下载；实际 apply 前必须补事务 / 备份创建 / 回滚 / `--prune` 二次确认与独立安全复验。
- WAL 数据库 dry-run 使用临时快照复制，若应用同时在写入可能产生复制竞态；正式 apply 前应要求短暂停写 / 使用备份窗口或 SQLite 备份 API（C1-R.2 设计）。
- 临时快照位于系统临时目录（权限 0700，finally 删除），包含本地数据库副本；若进程被 SIGKILL 可能遗留临时目录，需由后续清理策略处理。
- 备份预检不预估磁盘空间，不实际执行 `VACUUM INTO`；实际备份创建归 C1-R.2。
- CLI 假定本机操作者可信且本地文件权限由操作系统管理；`--owner` 通过本地 `user` 表解析；非 WAL 且无 sidecar 的库直接只读打开，未经文件系统写审计（测试覆盖哈希 / mtime）。
- 真实 C1-R.4 演练需用户本机参与并先备份；本轮未读取 / 验证真实导出、样本或 token。
- 既有 moderate `semver` 告警、真机 / 环境类验收仍按 M9 边界留待后续；共享校验逻辑与 `importJsonPackage` 存在部分重复，计划在下一次导入写入切片前抽取复用。
- 后续 C1-R.2 写入前必须补 `PRAGMA foreign_key_check` / 孤儿行与断引用检查（当前快照使用内连接，损坏 DB 的孤儿行不应被误判为 create）；正式 apply 要求短暂停写或明确备份窗口，并在实际写入切片重新进行 `security-guardian` 审查与 Review Gate。

## 6. 证据路径

- 原始证据：`artifacts/security/2026-12-24-mstodo-apply-preflight/`（`tests.txt`、`help.txt`、`controls.txt`）。
- 代码：`shared/migration/microsoft-todo-apply.ts`、`server/services/export/mstodo-apply.ts`、`scripts/apply-mstodo-import.ts`、`package.json`。
- 测试：`tests/unit/migration/microsoft-todo-apply.spec.ts`、`tests/unit/scripts/apply-mstodo-import.spec.ts`。
- 文档：`docs/guides/microsoft-todo-migration.md` §4.3、`docs/plan/todo.md` M9.1.1 / M9.1.2、本摘要。
- 审查记录：`artifacts/review-gate/2026-12-24-m9-c1r1.md`（gitignored，独立 code-reviewer 写入）。
