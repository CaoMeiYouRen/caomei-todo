# 实例维护者 CLI 匿名化与物理清理安全摘要（K1.3 追加授权）

> 日期：2026-12-29 │ 范围：`delete --anonymize`（匿名化）与 `delete --purge`（物理清理）两阶段清理流程、备份 / 确认 / 审计 / 文件删除边界与测试
> 审计依据：[审计规范 §3](../standards/audit.md)；项目覆盖见 [.ai/overrides/skills/security-guardian.md](../../.ai/overrides/skills/security-guardian.md)。
> 说明：用户 2026-12-29 明确授权 K1.3 匿名化 / 物理清理；本摘要对应本地提交 `54a71ca`（匿名化）与 `6628bfa`（物理清理）；不读取真实 `.env` / 用户数据，全部测试使用合成 SQLite fixture 与临时目录。

## 1. 结论

- **结论：Pass**。
- **security-guardian**：匿名化批（A1）首轮 Reject（1 blocker：verification 的 reset-password / delete-account token 以 `value=userId` 存储，仅按 identifier 删除会残留旧 token；3 warning：备份权限未收紧、SQLite `lower()` 仅 ASCII、头像 unlink 失败仍退出 0）→ 修复后 **Round 2 Pass（0 blocker / 0 open warning）**；物理清理批（A2）首轮 Pass（4 warning）→ Round 2 Reject（1 blocker B-R2-1：默认背景目录误写为 `./data/backgrounds`、空 env 未 trim 回退、`.env` 相对路径按 cwd 解析；另 `logScrub` 对 `list_id IS NULL` 三值逻辑未脱敏）→ 修复后 **Round 3 Pass（0 blocker；B-R2-1 关闭）**。
- **code-reviewer**：A1 首轮 Reject（当时安全记录缺失）→ Round 2 Pass；A2 首轮 Reject（安全记录缺失）→ Round 2 Reject（RG-B2 = B-R2-1、RG-W4 = `logScrub` NULL 三值逻辑）→ **Round 3 Pass**。
- 关键实现：
  - 两阶段流程：先 `user:delete` 软删除（`disabled=1`），再对已禁用用户执行 `delete --anonymize` 或 `delete --purge`（互斥）；均默认 dry-run，`--apply` 必须匹配目标 `--confirm` 且必须显式 `--backup <path>`；写入前 `backupDatabase`（`VACUUM INTO`）生成完整备份集（含 manifest / 附件 / 背景），备份失败不进入写事务；事务失败整体回滚并保留备份。
  - 匿名化：删除 session / account（credential + OAuth）/ verification / notification_channels / push_subscriptions / reminder_test_logs；verification 同时按 `value=userId` 与 JS Unicode 大小写匹配（`findVerificationIds`）；改写 user 为 `anonymized-<id>@deleted.invalid` / `已匿名化用户`、`emailVerified=0`、`image=NULL`、`disabled=1`；保留任务 / 列表 / 附件 / 成员 / 偏好；`changed` 计入 `image` 与计数，无变化时不更新 `updatedAt`、不追加审计；事务提交后按明确路径 `unlink` 头像；已匿名化账号禁止 `enable` / `reset-password`。
  - 物理清理：单个立即写事务内按外键顺序删除用户自有列表 / 分组 / 任务 / 步骤 / occurrence / 标签 / task_tags / 附件索引 / 提醒 / fires / agent / AI run / 任务指派 / 产出物 / MCP 请求、auth 行与通知 / 偏好 / 测试日志 / client_ops / 成员 / 邀请 / 共享通知；跨用户清理仅移除成员关系、邀请使用记录（置 NULL）、共享通知、清空指向该用户 / agent 的任务指派，并清理 `change_log`（自有列表 / 分组 / 标签 / 任务 / 步骤 / 提醒事件含 `list_id IS NULL` 删除；其他列表的 user / agent actor 置 NULL，计数用 `NOT COALESCE(deleteCondition, 0)` 排除已删行）；`audit_log` 历史保留并追加 `system / user_purge`；提交后按明确路径删除附件、未被其他列表共享引用的自定义背景与头像文件；`files.failed > 0` 输出错误并返回退出码 `2`。
  - 目录与备份：清理目录按 `options` → env → `.env` → 默认（`./data/attachments`、`./data/list-backgrounds`、`attachments/avatars`）`trim` 后回退并按 `projectRoot` 解析为绝对路径，备份与清理共用同一路径；备份数据库 / manifest 权限收紧至 `0600`，附件 / 背景目录 `0700`；`backupDatabase` 之外的自定义 `AVATARS_DIR`、`ARTIFACTS_DIR` 文件产出物按文档保留边界需人工备份 / 清理。
  - 输出：文本 / JSON / 审计仅含用户标识与计数字段，不输出密码哈希、token、verification 值、任务 / 附件正文；确认 / 错误不回显敏感输入。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`deep`（安全敏感账号清理、破坏性数据删除、备份 / 恢复与文件删除边界）。
- 测试环境：合成 SQLite fixture（29 张表最小列）+ 临时附件 / 背景 / 头像目录 + 真实集成进程（better-auth + 磁盘 SQLite）；未读取真实 `.env` / 用户数据。

| 检查项 | 覆盖 | 结果 / 证据 |
| --- | --- | --- |
| 备份与确认契约 | dry-run 不写库 / 不建备份 / 不删文件；apply 必须 `--confirm` + `--backup`；备份权限 0600/0700；备份失败不写库；目标冲突 / 等于源库 / WAL 后缀 / 互斥 / 非 delete 拒绝 | `user-maintenance-cleanup.spec.ts`；`user-maintenance.spec.ts` |
| 匿名化删除与保留 | session / account / verification（含 value=userId 与 Unicode 大小写）/ channels / push / testlogs 删除；任务 / 列表 / 附件保留；其他用户不变；头像删除；重复幂等；`enable` / `reset-password` 拒绝 | 单测匿名化用例；集成匿名化用例（旧会话 401、新密码登录失败、任务保留） |
| 物理清理范围与跨用户引用 | 29 张表逐项核对；自有数据删除；其他用户列表 / 任务保留；成员 / 邀请 / 共享通知 / 任务指派清理；`change_log` 含 `list_id IS NULL` 与 agent actor；备份保留；事务回滚；文件失败退出码 2 | 单测 purge 用例（含回滚 / 缺表 / 备份失败 / 共享背景保留）；集成 purge 用例（真实服务删除账号 / 列表 / 任务） |
| 目录 / 环境解析 | 默认 `data/list-backgrounds`、空 env trim 回退、`.env` 相对路径按项目根、备份与清理一致 | 单测「默认媒体目录、空 env 回退与 .env 相对路径按项目根解析」 |
| 文件删除边界 | 附件 / 自定义背景 / 头像仅按目录内校验路径 unlink；共享 `background_key` 保留；缺失计 missing、失败计 failed 并返回 2；事务失败不删文件 | 单测共享背景 / 文件失败用例；安全 Round 3 复核 |
| 敏感信息不泄露 | 密码哈希 / verification secret / token / 任务正文不出现在输出 / 错误 / JSON / audit meta；审计仅 `{ action, counts }` | 单测哨兵断言；安全审计核对 |
| 文档与代码同步 | 指南 §1/§3/§4/§4.1/§5、部署 / 架构 / 决策 ADR-039、规划载体 | 文档门禁与 Review Gate |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `server/services/users/anonymize.ts` / `purge.ts` verification 清理 | 覆盖 better-auth token 行（`value=userId`）与 Unicode 大小写邮箱匹配 | 初版仅匹配 identifier；安全首轮 Reject | 安全审计 Round 1；独立探针；`findVerificationIds` 单测 | 改用 JS Unicode 折叠 + `value=userId` 查询并按 id 删除 | fixed / verified |
| F2 | `scripts/user-maintenance.ts` 备份权限 | 备份集 PII 文件 / 目录权限受限 | 初版沿用默认 0644/0755 | 安全 Round 1 warning | `tightenBackupPermissions` 0600/0700（失败静默为残余） | fixed / verified |
| F3 | `scripts/user-maintenance.ts` 文件清理失败提示 | 文件无法删除时不得静默成功 | 初版仅计数仍退出 0 | 安全 A1 Round 1 warning；安全 Round 2 附项 W3 复核关闭 | `files.failed > 0` 输出错误并返回退出码 2 + 测试 | fixed / verified |
| F4 | `server/services/users/cleanup.ts` / 匿名化幂等 | 重复匿名化不改 `updatedAt` / 不追加审计；`changed` 包含 `image` | 初版无变化仍更新并写审计；`changed` 未计 image | code-reviewer A1 warning | 计入 image，`!userChanged` 跳过 UPDATE / audit | fixed / verified |
| F5 | `scripts/user-maintenance.ts` 清理目录解析 | 默认背景目录 `./data/list-backgrounds`；空 env 回退；`.env` 相对路径按项目根；备份与清理同一基准 | 初版误写 `./data/backgrounds`、`??` 未 trim 空串、cwd 解析 | 安全 A2 Round 2 Reject B-R2-1；code-reviewer RG-B2 | `firstNonEmpty` + `projectRoot` 解析；默认目录修正；单测默认 / 空 env / `.env` / 非根 cwd | fixed / verified |
| F6 | `server/services/users/purge.ts` `change_log` 清理 | `list_id IS NULL` 的历史任务 / 步骤 / 提醒日志删除；user / agent actor 脱敏且计数准确 | 初版按 list_id/actor 漏历史行，`NOT (NULL)` 导致不脱敏，scrub 计数重叠 | 安全 A2 W1 / S1；code-reviewer RG-W4 / RG-S1 | 增加实体 id 条件、agent actor、`NOT COALESCE`；新增 fixture 行与断言 | fixed / verified |
| F7 | `server/services/users/purge.ts` 背景文件删除 | 共享同一 `background_key` 的其他列表文件不得误删 | 初版按 owned lists 全部删除 | code-reviewer RG-W5；安全 A2 Round 1 | 背景查询 `NOT EXISTS` 排除其他 owner 引用；共享背景保留测试 | fixed / verified |
| F8 | `backupDatabase` 与自定义 `AVATARS_DIR` / `ARTIFACTS_DIR` | 备份可恢复边界清晰，不得静默丢文件 | 独立头像目录与 file 产出物不在备份集 / 不自动删除 | 安全 A2 W2 / W4；code-reviewer RG-W1 | 在指南 §4.1 记录保留边界与清理前人工备份 / 清理前置；维持默认嵌套路径自动备份 | verified（文档化残余） |
| F9 | 安全 / 审查 suggestions | 记录可接受残余 | `files.skipped > 0` 不告警、跨用户任务指派未写同步日志 / 版本、CLI / JSON `target` 保留旧邮箱、`chmodSync` 失败静默、任意备份路径、同 owner 重复 `background_key` 计数、`applyUserPasswordReset` 先哈希后拒绝 | 安全 Round 2/3 suggestions；code-reviewer follow-up | 登记残余与后续优化条件，不阻断本次清理实现 | accepted（非阻塞） |

## 4. 关键实测值

- 定向单元：`pnpm exec vitest run tests/unit/scripts/user-maintenance-cleanup.spec.ts tests/unit/scripts/user-maintenance.spec.ts` → **2 文件 / 28 测试通过**。
- 真实服务集成：`pnpm exec vitest run --config vitest.integration.config.ts tests/integration/user-maintenance-auth.spec.ts` → **1 文件 / 5 测试通过**（含匿名化后旧会话 401 / 新密码失败 / 任务保留、`enable` 拒绝、物理清理删除账号 / 列表 / 任务）。
- 静态检查：`pnpm typecheck` 通过；定向 eslint 0 error / 0 warning；`git diff --check` 无异常。
- 切片规模：匿名化 A1 6 文件 / 797 行新增（提交 `54a71ca`）；物理清理 A2 5 文件 / 768 行新增（提交 `6628bfa`），均 ≤10 文件 / ≤800 行。

## 5. 未覆盖边界与残余风险

- 未对真实用户 / 生产数据库执行任何清理；未读取真实 `.env` / 用户数据 / token；恢复演练仅验证备份集生成（含 manifest 与附件目录），未做真实停机恢复切换到独立目录的完整演练。
- 独立配置在 `ATTACHMENTS_DIR` 之外的 `AVATARS_DIR`、`ARTIFACTS_DIR` 下 `file` 产出物不在 `backupDatabase` 备份集内，且物理清理只删除 `task_artifacts` 行不自动删除磁盘产出物；已在指南 §4.1 要求清理前人工备份 / 清理。
- 物理清理删除自有共享列表会使其他成员失去该列表访问；保留策略已在指南 §4.1 记录，未提供列表所有权转移功能。
- `audit_log` 历史记录保留（仅 ID / 计数）；其他用户列表 `change_log` 保留同步历史仅将 actor 置 NULL；客户端已缓存内容不可由服务端撤回。
- 文件删除在事务提交后按明确路径执行，若进程在提交后 / 文件删除前崩溃，可能留下孤儿文件；附件 / 背景可由既有维护 tick 对账清理，头像需按备份人工核对；`chmodSync` 失败不阻断业务流程，需人工核对备份权限。
- 未实测 Windows 文件占用 / 权限失败、真实并发写入 WAL 备份竞态；同 owner 异常重复 `background_key` 的 `files.planned` 计数可能偏大；`files.skipped > 0` 当前不计失败。
- CLI / JSON `target` 仍包含旧邮箱与显示名（与 `list` / `show` / 其他变更命令一致），清理结果计数不包含任务 / 附件正文。

## 6. 证据路径

- 安全审计记录：`artifacts/security/2026-12-29-user-maintenance-anonymize/security-review.md`（Round 1 Reject → Round 2 Pass）、`artifacts/security/2026-12-29-user-maintenance-purge/security-review.md`（Round 1 Pass → Round 2 Reject B-R2-1 → Round 3 Pass）。
- Review Gate 记录：`artifacts/review-gate/2026-12-29-k13-anonymize.md`（Round 1 Reject → Round 2 Pass）、`artifacts/review-gate/2026-12-29-k13-purge.md`（Round 1 Reject → Round 2 Reject → Round 3 Pass）。
- 提交：`54a71ca feat(users): 支持维护者 CLI 匿名化账号`；`6628bfa feat(users): 支持维护者 CLI 物理清理账号`。
- 代码：`server/services/users/cleanup.ts`、`server/services/users/anonymize.ts`、`server/services/users/purge.ts`、`server/services/users/maintenance.ts`、`scripts/user-maintenance.ts`。
- 测试：`tests/unit/scripts/user-maintenance-cleanup.spec.ts`、`tests/unit/scripts/user-maintenance.spec.ts`、`tests/integration/user-maintenance-auth.spec.ts`。
- 文档：`docs/guides/user-maintenance.md`、`docs/guides/deployment.md`、`docs/design/02-architecture.md`、`docs/design/03-decisions.md`（ADR-039）。
