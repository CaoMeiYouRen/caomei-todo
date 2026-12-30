# 实例维护者 CLI 指南

> 日期：2026-12-29 │ 范围：M10.1.1（K1.1）只读盘点与安全确认契约 + M10.1.2（K1.2）禁用 / 启用与撤销会话 + M10.1.3（K1.3）重置密码、软删除与 2026-12-29 授权的匿名化 / 物理清理。
> 相关：[部署指南 §1.4](./deployment.md#14-创建首用户) · [规划规范 §9](../standards/planning.md#9-本项目当前映射) · [安全规范](../standards/security.md) · [K1.1 安全审计摘要](../audits/2026-12-25-security-user-maintenance-cli.md) · [K1.2 安全审计摘要](../audits/2026-12-26-security-user-maintenance-disable.md) · [K1.3 重置密码 / 软删除摘要](../audits/2026-12-26-security-user-maintenance-password-delete.md) · [K1.3 匿名化 / 物理清理摘要](../audits/2026-12-29-security-user-maintenance-cleanup.md) · [M10 归档](../plan/archive/todo-archive-phases-m10.md)

## 1. 定位与安全边界

维护者 CLI 面向自托管实例运维者，在**没有 SMTP、没有管理后台**的情况下查看与维护本地账号。当前提供只读盘点、禁用 / 启用 / 撤销会话、重置密码、软删除与（2026-12-29 授权）匿名化 / 物理清理：

- `list` / `show` 仅以只读方式打开 SQLite（不执行 migration、不创建数据库、不写数据库、不访问网络）。
- 所有变更命令（`disable` / `enable` / `revoke-sessions` / `delete` / `reset-password` 及 `delete --anonymize` / `delete --purge`）默认 dry-run（只读预览，不写库）；只有显式 `--apply --confirm <用户 ID 或邮箱>` 才在单个立即写事务内写入；匿名化与物理清理在 `--apply` 时还必须显式提供 `--backup <path>`。
- 输出仅白名单用户元数据、会话计数与变更计数：`id`、`email`、`name`、`emailVerified`、`disabled`、`createdAt`、`updatedAt`、`sessions.active`、`sessions.total`（清理结果含 `target` / `before` / `changed` / `counts` / `files`；`target` 沿用旧邮箱与显示名，不输出密码哈希 / token / 任务正文）；**不读取也不输出**密码哈希、会话 token、verification 值、任务 / 邮件 / 附件正文；新密码只从标准输入读取，不通过命令行参数、不写入日志。
- 禁用状态由 better-auth `user.disabled` 字段持久化（`additionalFields`，`input: false` 禁止客户端修改）；应用启动期由 `better-auth/db/migration` 自动补充列并保留既有用户。
- 禁用时同时删除该用户全部 `session` 行；`createAuthOptions` 的 `session.create.before` 拒绝为禁用用户创建新会话，`session.create.after` 复查禁用状态并删除命中会话 + 抛错收窄并发窗口；`requireUser` 对禁用用户一律 401。
- `reset-password` 使用 better-auth 的 `hashPassword` 更新 / 新建 credential account 并删除目标全部会话，旧会话与旧密码立即失效；不修改任务 / 附件数据。
- `delete`（默认）是**软删除**：等价于禁用账号并撤销会话，保留用户记录与全部任务 / 附件数据，可通过 `enable` 恢复。
- `delete --anonymize`：仅对**已软删除（disabled）**用户执行；默认 dry-run；`--apply --confirm ... --backup <path>` 才写入。先创建备份集，再在单个立即写事务内删除目标全部会话、凭据 / OAuth 账户、验证记录、通知通道、推送订阅与测试提醒日志，把 `user` 改写为 `anonymized-<id>@deleted.invalid` / `已匿名化用户` / `emailVerified=0` / `image=NULL` / `disabled=1`，写入审计日志（仅计数）；**保留**任务 / 列表 / 附件 / 成员 / 偏好等业务数据；事务提交后按明确路径删除头像文件；重复执行为幂等 `changed=false`；已匿名化账号不可 `enable` 或 `reset-password`。
- `delete --purge`：仅对**已软删除（disabled）**用户执行；默认 dry-run；`--apply --confirm ... --backup <path>` 才写入。先创建备份集，再在单个立即写事务内物理删除该用户自有数据（列表 / 分组 / 任务 / 步骤 / occurrence / 标签 / 附件索引 / 提醒 / fires / agent / AI run / 任务指派 / 产出物 / MCP 请求）、auth 表（user / session / account / verification）、通知通道 / 推送订阅 / 偏好 / 测试提醒日志 / 客户端操作 / 邀请 / 成员关系与共享通知，并清理其他用户列表上的成员、邀请使用记录、任务指派引用（清空指派）与 `change_log`（自有列表 / 分组 / 标签 / 任务 / 步骤 / 提醒事件含 `list_id IS NULL` 记录删除；其他列表事件仅将 user / agent actor 置 NULL）；写入审计日志；事务提交后按明确路径删除附件、未被其他列表共享引用的自定义列表背景与头像文件；`audit_log` 保留并追加系统审计条目。**不可逆**，仅用于已授权的实例数据清理。
- 不读取 `migration/` 真实数据 / 样本 / token，测试仅使用合成 SQLite fixture。

> 红线：项目规定“删除一律软删除 + 可恢复”；默认不物理级联删除任务 / 附件数据。`--anonymize` / `--purge` 是两阶段流程的第二阶段，必须先执行 `user:delete` 软删除，再显式 `--apply --confirm --backup`；变更前仍建议按 [部署指南 §6](./deployment.md#6-备份与恢复) 做一次完整备份（`pnpm db:backup`），并核对 [备份与恢复](../design/13-backup-restore.md)。

## 2. 前置条件与数据库选择

- 需要源码仓库与 Node.js / `tsx`（与 `pnpm user:create` 相同；运行时镜像内没有这些脚本）。
- 需要目标实例的 SQLite 文件路径，或环境变量 `DATABASE_URL=sqlite://...`。优先级：
  1. `--database <path>`（SQLite 文件路径或 `sqlite://` URL）；
  2. 环境变量 `DATABASE_URL`；
  3. 仓库根目录 `.env` 中的 `DATABASE_URL`；
  4. 默认 `sqlite://./data/caomei-todo.sqlite`（相对当前工作目录）。
- 不支持 `:memory:`；数据库文件不存在、损坏、缺少 `user` / `session` 表或必要列时 fail-closed 并返回退出码 `2`。
- 变更命令（`disable` / `enable` / `revoke-sessions` / `delete` / `reset-password`）要求 `user.disabled` 列已存在；旧库请先启动应用或运行 `pnpm user:create` 让 better-auth migration 补齐列，否则干跑与写入都会 fail-closed（退出码 `2`，提示缺少 `disabled` 列）。`reset-password` 还要求 better-auth `account` 表必要列存在；`--anonymize` / `--purge` 要求完整应用 schema（auth + 列表 / 任务 / 附件 / 提醒 / 通知 / 审计等 29 张表），缺表时 fail-closed 且不修改数据。
- 匿名化 / 物理清理要求目标已禁用（`disabled=1`），否则退出码 `1` 并提示先执行 `user:delete` 软删除；`--anonymize` / `--purge` 互斥且仅支持 `delete`；`--backup` 仅用于 `delete --anonymize / --purge`，`--apply` 时必须提供，目标不得等于源数据库、不得是 `-wal` / `-shm` / `-journal` 文件，且不得与已存在的同名备份 / manifest / 附件 / 背景 / 头像 / 产出物 sidecar 冲突。
- 只读命令在 WAL / sidecar 数据库上使用权限受限（`0700`）临时快照并在结束后清理（复制 / 打开失败也会清理）；变更命令直接打开目标库并设置 `busy_timeout=5000` 与 `foreign_keys=ON`，建议低峰 / 停写运行，进程被强杀时临时快照可能残留（`caomei-user-inventory-*`）。匿名化 / 物理清理的备份由 `backupDatabase` 用 `VACUUM INTO` 生成（含 `.manifest.json`、存在时的附件 / 背景目录与独立头像 / 产出物目录，权限收紧为 `0600` / `0700`），备份失败则不进入写入事务；写入事务失败整体回滚并保留已创建备份。

## 3. 命令与输出

```bash
# 用户列表（文本 / JSON）
pnpm user:list --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:list --database /srv/caomei-todo/data/caomei-todo.sqlite --json

# 单用户信息（按 ID 或邮箱，邮箱大小写不敏感）
pnpm user:show --user admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:show --user 01a2adac-7ac3-72c7-baa1-eb59b13388bc --json

# 禁用 / 启用 / 撤销会话：默认 dry-run 预览（不写库）
pnpm user:disable --user admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:enable --user admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:revoke-sessions --user admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite

# 显式写入：必须 --apply 且 --confirm 匹配目标 ID 或邮箱
pnpm user:disable --user admin@example.com --apply --confirm admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:enable --user admin@example.com --apply --confirm admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:revoke-sessions --user admin@example.com --apply --confirm admin@example.com --json

# 重置密码：新密码仅从标准输入读取（推荐先 read -rs 避免 shell 历史 / 进程列表泄露）
read -rs NEW_PASSWORD
printf '%s\n' "$NEW_PASSWORD" | pnpm user:reset-password --user admin@example.com --password-stdin \
  --apply --confirm admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
unset NEW_PASSWORD

# 软删除：禁用并撤销会话，保留用户 / 任务 / 附件数据，可经 user:enable 恢复
pnpm user:delete --user admin@example.com --apply --confirm admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite

# 匿名化（需先软删除；dry-run 预览；apply 必须提供 --backup）
pnpm user:delete --user admin@example.com --anonymize --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:delete --user admin@example.com --anonymize --apply --confirm admin@example.com \
  --backup /srv/caomei-todo/backups/anonymize-admin.sqlite --database /srv/caomei-todo/data/caomei-todo.sqlite

# 物理清理（不可逆；需先软删除；apply 必须提供 --backup；先确认备份与保留策略）
pnpm user:delete --user admin@example.com --purge --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:delete --user admin@example.com --purge --apply --confirm admin@example.com \
  --backup /srv/caomei-todo/backups/purge-admin.sqlite --database /srv/caomei-todo/data/caomei-todo.sqlite

# 帮助
pnpm user:list --help
```

也可直接运行入口脚本：

```bash
pnpm exec tsx scripts/user-maintenance.ts list --database ./data/caomei-todo.sqlite
pnpm exec tsx scripts/user-maintenance.ts show --user admin@example.com
pnpm exec tsx scripts/user-maintenance.ts disable --user admin@example.com --apply --confirm admin@example.com
```

### 3.1 输出字段

| 字段 | 说明 |
| --- | --- |
| `id` | 用户 ID（UUIDv7） |
| `email` | 登录邮箱 |
| `name` | 显示名 |
| `emailVerified` | 邮箱验证状态（布尔） |
| `disabled` | 禁用状态（布尔）；旧库缺列时只读输出 `false`，变更命令要求先迁移 |
| `createdAt` / `updatedAt` | 用户记录创建 / 更新时间（ISO 文本） |
| `sessions.active` | 未过期会话数（`expiresAt > 当前时间`；测试可注入 `now`） |
| `sessions.total` | 会话总数 |

- 文本输出：`list` 按 `lower(email)`、`id` 排序，逐行输出 ID / 邮箱 / 显示名 / 禁用状态 / 活跃与总会话 / 创建时间；`show` 输出字段名与值；文本字段中的控制字符 / ANSI 转义会替换为 `?`，避免污染终端，脚本消费建议使用 `--json`。
- JSON 输出：`list` 为 `{ "users": [...], "total": N }`；`show` 为 `{ "user": {...} }`；变更命令为 `{ "mutation": { action, applied, target, before, after, changed, sessionsToRevoke, sessionsRevoked, confirmedBy?, credentialAccount? } }`；`credentialAccount` 仅 `reset-password` 写入时返回 `updated` / `created`；匿名化 / 物理清理为 `{ "cleanup": { action, applied, target, before, changed, counts, files, confirmedBy?, anonymizedEmail? } }`，`files` 仅含 `planned` / `deleted` / `missing` / `failed` / `skipped` 计数，不输出文件路径；控制字符由 JSON 转义。
- 查询全部使用参数化 SQL；`show` 支持按 ID 或邮箱查询，邮箱大小写不敏感（支持 Unicode）；若存在多个仅大小写不同的邮箱匹配则 fail-closed 并提示改用用户 ID；未找到时不回显输入内容。

### 3.2 退出码

| 退出码 | 含义 |
| --- | --- |
| `0` | 成功（含 `--help`、空用户列表、幂等无变化） |
| `1` | 参数 / 命令 / 确认拒绝（未知子命令、缺少 `--user`、只读命令带 `--apply` / `--confirm`、`--apply` 缺确认 / 确认不匹配 / 与 `--dry-run` 冲突、`--anonymize` / `--purge` 互斥或用于非 `delete`、清理 `--apply` 缺 `--backup`、备份目标冲突、目标尚未禁用、已匿名化账号 `enable` / `reset-password` 等） |
| `2` | 数据源 / 维护错误（数据库不存在、`:memory:`、损坏、缺少必要表 / 列、备份失败、事务失败、查询 / 写入失败、清理后文件删除失败需人工核对） |
| `3` | 目标用户不存在（`show` 或变更命令） |

## 4. 安全确认契约与变更语义

只读命令拒绝 `--apply` / `--confirm`。变更命令实现 `resolveMutationConfirmation`：

- **默认 dry-run**：未提供 `--apply` 时只输出影响预览，不写数据库；`--dry-run` 可显式声明只读；`--apply` 与 `--dry-run` 不能同时使用。
- **显式确认**：`--apply` 必须同时提供 `--confirm <目标用户 ID 或邮箱>`，且 `--confirm` 必须与目标用户 ID 完全一致或与目标邮箱大小写不敏感一致；缺少 / 不匹配直接拒绝（退出码 `1`）。
- **不单独使用 `--confirm`**：未提供 `--apply` 时出现 `--confirm` 直接拒绝。
- **原子事务**：变更在 SQLite 立即写事务内执行，并在事务内重新校验目标与确认值；目标不存在返回退出码 `3` 且不写库；更新 / 删除任一步失败整体回滚，不产生半成品。
- **变更语义**：
  - `disable`：设置 `disabled=1` 并删除目标用户全部会话；重复禁用幂等；不修改任务 / 附件 / 其他用户。
  - `enable`：设置 `disabled=0`；对已禁用账号会清掉残留旧会话（避免旧凭据复活）；对已启用账号是幂等无操作，不会踢掉在线会话。
  - `revoke-sessions`：仅删除目标用户全部会话，不改变禁用状态；重复执行幂等。
  - `reset-password`：新密码长度 8–128 字符，仅经 `--password-stdin` 读取；使用 better-auth `hashPassword` 更新现有 credential account 或新建缺失的 credential account，更新 `user.updatedAt` 并删除目标全部会话；旧密码与旧会话立即失效；重复执行幂等可用。
  - `delete`（软删除）：设置 `disabled=1` 并删除目标全部会话；**保留**用户行、任务、附件与他人的数据；可执行 `enable` 恢复。
  - `delete --anonymize`：要求目标已 `disabled=1`；删除目标 session / account（含 OAuth）/ verification（按旧邮箱或用户 ID，大小写不敏感）/ notification_channels / push_subscriptions / reminder_test_logs；改写 `user` 身份字段并清空头像；保留任务 / 列表 / 附件 / 成员 / 偏好；写 `audit_log`（`user_anonymize`，仅计数）；事务提交后删除头像文件；重复执行为幂等 `changed=false`；已匿名化账号禁止 `enable` / `reset-password`。
  - `delete --purge`：要求目标已 `disabled=1`；删除目标自有数据与 auth 行（见 §1），清理其他用户列表上的成员 / 邀请 / 共享通知 / 任务指派（清空指派）与 `change_log`（自有列表下全部事件及 `task` / `step` / `reminder` 实体含 `list_id IS NULL` 记录删除；其他列表事件仅将 user / agent actor 置 NULL）；写 `audit_log`（`user_purge`，仅计数）；事务提交后按明确路径删除附件 / 未被其他列表共享引用的自定义背景 / 头像文件；目标不存在时退出码 `3` 且不建备份。
- **回滚说明**：误禁用 / 误软删除可执行 `pnpm user:enable --user ... --apply --confirm ...` 恢复登录（任务与附件数据从未改动）；重置密码后如需恢复旧密码，请用变更前备份恢复；匿名化 / 物理清理是不可逆操作，`--apply` 必须显式提供 `--backup <path>`，CLI 在写入前用 `backupDatabase`（`VACUUM INTO`）生成备份集（含 manifest、附件 / 背景与独立头像 / 产出物目录），写入失败事务回滚并保留备份；如需回到操作前状态，先停止应用，再按 [备份与恢复](../design/13-backup-restore.md) 用该备份恢复到独立目标目录并校验换入（`pnpm db:restore`）。普通变更命令不会自动创建备份，仍建议先运行 `pnpm db:backup`。
- 确认 / 错误信息不回显用户输入、确认值与新密码，日志仅含用户标识与计数，不含密码 / token / 任务内容；`--json` 输出不包含会话 token 或密码哈希；匿名化 / 物理清理输出不回显备份路径与旧邮箱以外的任务 / 附件内容。

### 4.1 删除 / 匿名化 / 物理清理边界

- **默认路径**：`user:delete` 是软删除（禁用 + 撤销会话 + 保留数据），符合项目「不删除用户数据：删除一律软删除 + 可恢复」红线；`user:enable` 可恢复。
- **两阶段清理（2026-12-29 授权）**：先 `user:delete` 软删除，再按需执行 `delete --anonymize` 或 `delete --purge`；两者互斥，均要求 `disabled=1`、显式 `--apply --confirm <用户 ID 或邮箱> --backup <path>`，默认 dry-run；dry-run 不写库、不创建备份、不删除文件。
- **匿名化保留策略**：只移除账号身份与登录 / 外部触达数据（会话、凭据账户、验证记录、通知通道、推送订阅、测试提醒日志、头像），保留任务 / 列表 / 附件 / 成员 / 偏好等业务数据与它们对 `user.id` 的引用；`user` 行保留为 `anonymized-<id>@deleted.invalid` / `已匿名化用户` 且保持 `disabled=1`，不能重新启用或重置密码。
- **物理清理保留策略**：删除该用户自有数据与 auth 行；其他用户自有列表 / 任务保留，仅移除该用户（及其 agent）的成员关系、邀请、共享通知与已指向该用户 / agent 的任务指派；`change_log` 中该用户自有列表下全部事件及 `task` / `step` / `reminder` 实体（含 `list_id IS NULL` 记录）删除，其他列表事件仅将 user / agent actor 置 NULL 以保留协作者同步语义；`audit_log` 历史记录保留（仅 ID / 计数），并追加 `system / user_purge` 审计条目。不得直接调用 better-auth 物理删除接口（相关表存在 `ON DELETE CASCADE`），也不得裸拷或删除运行中的 SQLite / WAL 文件。
- **文件删除边界**：附件、自定义列表背景与头像在事务提交后按数据库收集的明确路径逐个 `unlink`（校验路径位于对应目录内；共享同一 `background_key` 且仍被其他列表引用的背景文件不删除）；已缺失文件计为 `missing`，无权 / 占用等失败计为 `failed`、路径无效或缺失记录记为 `skipped`；`failed > 0` 或 `skipped > 0` 时保留备份并返回退出码 `2` 以便人工核对恢复；数据库事务失败不删除任何文件。已删除行若在文件清理前崩溃，附件 / 背景孤儿可由既有维护 tick 原样对账清理，头像文件需人工按备份核对。
- **目录解析与备份边界**：匿名化 / 物理清理按调用选项 → 环境变量 → `.env` → 默认值（`./data/attachments`、`./data/list-backgrounds`、`attachments/avatars`、`./data/artifacts`；空字符串按未设置回退）相对项目根解析为绝对路径；附件 / 背景 / 头像目录同时用于 `backupDatabase` 与文件清理，`ARTIFACTS_DIR` 仅用于备份且物理清理不自动删除产出物文件；`--backup` 只决定备份目标与 sidecar 位置。`backupDatabase` 备份 SQLite + 附件目录 + 自定义背景目录，并在独立 `AVATARS_DIR` / `ARTIFACTS_DIR` 位于 `ATTACHMENTS_DIR` 之外时额外备份为 `.avatars` / `.artifacts` sidecar（manifest 记录计数，`db:restore` 会恢复到目标目录的 `avatars/`、`artifacts/`；位于附件目录内时随附件一起复制）；物理清理仍只删除 `task_artifacts` 数据库行，不会自动删除 `ARTIFACTS_DIR` 磁盘产出物文件，仍请按需人工清理产出物文件。

## 5. 验证与证据

```bash
pnpm exec vitest run tests/unit/scripts/user-maintenance.spec.ts tests/unit/scripts/user-maintenance-cleanup.spec.ts tests/unit/auth/auth-disabled.spec.ts
pnpm build && pnpm exec vitest run --config vitest.integration.config.ts tests/integration/user-maintenance-auth.spec.ts
pnpm check
```

测试覆盖：只读输出白名单与敏感字段不泄露、SQL 参数化 / 注入字符串未命中、禁用列存在 / 缺失兼容、活跃会话 `now` 注入、空列表 / 未找到、WAL / sidecar 临时快照不改源库（含失败清理与 clean-close WAL 分支）、文本输出控制字符清洗、Unicode 邮箱与大小写歧义 fail-closed、数据库缺失 / `:memory:` / 损坏 / 缺表缺列 fail-closed、参数与只读拒绝、确认契约各分支；禁用 / 启用 / 撤销会话 dry-run 与 apply、幂等、缺失 `disabled` 列 fail-closed、事务失败回滚、任务 / 附件计数不变、用户 / 会话 / 其他用户隔离；重置密码 dry-run / 缺 `--password-stdin` / 缺确认 / 短密码拒绝且不读密码、哈希更新与新建 credential account、重复重置、事务回滚、密码不进入日志 / 错误 / JSON；软删除保留用户与任务 / 附件并可 `enable` 恢复；匿名化 dry-run / 备份必填 / 确认 / 事务应用 / 幂等 / 禁止启用或重置、保留任务与附件、头像删除、审计与敏感值不泄露；物理清理 dry-run / 计数与引用清理（含 `change_log` `list_id IS NULL` 与 agent actor）/ 共享背景保留 / 文件删除与失败 / 跳过路径告警退出码 / 备份保留 / 事务回滚 / 备份目标冲突 / 缺表 fail-closed / 参数互斥；better-auth 旧库迁移补 `disabled` 列与登录 / 会话拦截；真实服务集成层验证旧 cookie 401、禁用无法登录、启用后可重新登录与任务保留、撤销会话后旧 cookie 失效、重置密码后旧密码 / 旧会话失效且新密码可登录、匿名化后保留任务且无法登录、物理清理删除账号与数据。安全审计摘要见 [2026-12-25-security-user-maintenance-cli.md](../audits/2026-12-25-security-user-maintenance-cli.md)、[2026-12-26-security-user-maintenance-disable.md](../audits/2026-12-26-security-user-maintenance-disable.md)、[2026-12-26-security-user-maintenance-password-delete.md](../audits/2026-12-26-security-user-maintenance-password-delete.md) 与 [2026-12-29-security-user-maintenance-cleanup.md](../audits/2026-12-29-security-user-maintenance-cleanup.md)。
