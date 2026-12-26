# 实例维护者 CLI 指南

> 日期：2026-12-26 │ 范围：M10.1.1（K1.1）只读盘点与安全确认契约 + M10.1.2（K1.2）禁用 / 启用与撤销会话 + M10.1.3（K1.3）重置密码与删除 / 匿名化边界。
> 相关：[部署指南 §1.4](./deployment.md#14-创建首用户) · [规划规范 §9](../standards/planning.md#9-本项目当前映射) · [安全规范](../standards/security.md) · [K1.1 安全审计摘要](../audits/2026-12-25-security-user-maintenance-cli.md) · [K1.2 安全审计摘要](../audits/2026-12-26-security-user-maintenance-disable.md) · [K1.3 安全审计摘要](../audits/2026-12-26-security-user-maintenance-password-delete.md) · [M10 归档](../plan/archive/todo-archive-phases-m10.md)

## 1. 定位与安全边界

维护者 CLI 面向自托管实例运维者，在**没有 SMTP、没有管理后台**的情况下查看与维护本地账号。当前提供只读盘点、禁用 / 启用 / 撤销会话、重置密码与软删除边界：

- `list` / `show` 仅以只读方式打开 SQLite（不执行 migration、不创建数据库、不写数据库、不访问网络）。
- 所有变更命令（`disable` / `enable` / `revoke-sessions` / `delete` / `reset-password`）默认 dry-run（只读预览，不写库）；只有显式 `--apply --confirm <用户 ID 或邮箱>` 才在单个立即写事务内写入。
- 输出仅白名单用户元数据、会话计数与变更计数：`id`、`email`、`name`、`emailVerified`、`disabled`、`createdAt`、`updatedAt`、`sessions.active`、`sessions.total`；**不读取也不输出**密码哈希、会话 token、verification 值、任务 / 邮件 / 附件正文；新密码只从标准输入读取，不通过命令行参数、不写入日志。
- 禁用状态由 better-auth `user.disabled` 字段持久化（`additionalFields`，`input: false` 禁止客户端修改）；应用启动期由 `better-auth/db/migration` 自动补充列并保留既有用户。
- 禁用时同时删除该用户全部 `session` 行；`createAuthOptions` 的 `session.create.before` 拒绝为禁用用户创建新会话，`session.create.after` 复查禁用状态并删除命中会话 + 抛错收窄并发窗口；`requireUser` 对禁用用户一律 401。
- `reset-password` 使用 better-auth 的 `hashPassword` 更新 / 新建 credential account 并删除目标全部会话，旧会话与旧密码立即失效；不修改任务 / 附件数据。
- `delete` 是**软删除**：等价于禁用账号并撤销会话，保留用户记录与全部任务 / 附件数据，可通过 `enable` 恢复；不物理删除用户 / 任务 / 附件。
- **匿名化 / 物理清理未实现**：`--purge` / `--anonymize` 被显式拒绝（退出码 `1`）；物理清理需单独授权、先备份并明确保留策略，见 §4.1。
- 不读取 `migration/` 真实数据 / 样本 / token，测试仅使用合成 SQLite fixture。

> 红线：项目规定“删除一律软删除 + 可恢复”；默认不物理级联删除任务 / 附件数据。任何变更操作前请先按 [部署指南 §6](./deployment.md#6-备份与恢复) 备份（`pnpm db:backup`），并核对 [备份与恢复](../design/13-backup-restore.md)。

## 2. 前置条件与数据库选择

- 需要源码仓库与 Node.js / `tsx`（与 `pnpm user:create` 相同；运行时镜像内没有这些脚本）。
- 需要目标实例的 SQLite 文件路径，或环境变量 `DATABASE_URL=sqlite://...`。优先级：
  1. `--database <path>`（SQLite 文件路径或 `sqlite://` URL）；
  2. 环境变量 `DATABASE_URL`；
  3. 仓库根目录 `.env` 中的 `DATABASE_URL`；
  4. 默认 `sqlite://./data/caomei-todo.sqlite`（相对当前工作目录）。
- 不支持 `:memory:`；数据库文件不存在、损坏、缺少 `user` / `session` 表或必要列时 fail-closed 并返回退出码 `2`。
- 变更命令（`disable` / `enable` / `revoke-sessions` / `delete` / `reset-password`）要求 `user.disabled` 列已存在；旧库请先启动应用或运行 `pnpm user:create` 让 better-auth migration 补齐列，否则干跑与写入都会 fail-closed（退出码 `2`，提示缺少 `disabled` 列）。`reset-password` 还要求 better-auth `account` 表必要列存在。
- 只读命令在 WAL / sidecar 数据库上使用权限受限（`0700`）临时快照并在结束后清理（复制 / 打开失败也会清理）；变更命令直接打开目标库并设置 `busy_timeout=5000` 与 `foreign_keys=ON`，建议低峰 / 停写运行，进程被强杀时临时快照可能残留（`caomei-user-inventory-*`）。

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
# --purge / --anonymize 当前被拒绝（未授权，不实现物理清理 / 匿名化）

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
- JSON 输出：`list` 为 `{ "users": [...], "total": N }`；`show` 为 `{ "user": {...} }`；变更命令为 `{ "mutation": { action, applied, target, before, after, changed, sessionsToRevoke, sessionsRevoked, confirmedBy?, credentialAccount? } }`；`credentialAccount` 仅 `reset-password` 写入时返回 `updated` / `created`；控制字符由 JSON 转义。
- 查询全部使用参数化 SQL；`show` 支持按 ID 或邮箱查询，邮箱大小写不敏感（支持 Unicode）；若存在多个仅大小写不同的邮箱匹配则 fail-closed 并提示改用用户 ID；未找到时不回显输入内容。

### 3.2 退出码

| 退出码 | 含义 |
| --- | --- |
| `0` | 成功（含 `--help`、空用户列表、幂等无变化） |
| `1` | 参数 / 命令 / 确认拒绝（未知子命令、缺少 `--user`、只读命令带 `--apply` / `--confirm`、`--apply` 缺确认 / 确认不匹配 / 与 `--dry-run` 冲突等） |
| `2` | 数据源 / 维护错误（数据库不存在、`:memory:`、损坏、缺少必要表 / 列、事务失败、查询 / 写入失败） |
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
  - `delete`（软删除）：设置 `disabled=1` 并删除目标全部会话；**保留**用户行、任务、附件与他人的数据；可执行 `enable` 恢复。不实现匿名化或物理删除。
- **回滚说明**：误禁用 / 误软删除可执行 `pnpm user:enable --user ... --apply --confirm ...` 恢复登录（任务与附件数据从未改动）；重置密码后如需恢复旧密码，请用变更前备份恢复；如需回到操作前状态，先停止应用，再按 [备份与恢复](../design/13-backup-restore.md) 用变更前备份恢复到独立目标目录并校验换入（`pnpm db:restore`）。CLI 不会自动创建备份，变更前请先运行 `pnpm db:backup`；失败写入在事务内整体回滚。
- 确认 / 错误信息不回显用户输入、确认值与新密码，日志仅含用户标识与计数，不含密码 / token / 任务内容；`--json` 输出不包含会话 token 或密码哈希。

### 4.1 删除 / 匿名化 / 物理清理边界

- **默认路径**：`user:delete` 是软删除（禁用 + 撤销会话 + 保留数据），符合项目「不删除用户数据：删除一律软删除 + 可恢复」红线；`user:enable` 可恢复。
- **不实现**：`--purge`、`--anonymize` 当前一律拒绝（退出码 `1`），不做任务 / 附件级联删除、不做用户行物理删除、不做匿名化改写。
- **未来物理清理前置条件**：必须由用户单独授权、先完成并验证 `pnpm db:backup` 备份、明确数据保留 / 清理策略与可恢复窗口，并提供独立 dry-run / 二次确认与审计摘要；不得直接调用 better-auth 的用户物理删除接口（相关表存在 `ON DELETE CASCADE`，会级联删除任务 / 列表数据），也不得裸拷或删除运行中的 SQLite / WAL 文件。

## 5. 验证与证据

```bash
pnpm exec vitest run tests/unit/scripts/user-maintenance.spec.ts tests/unit/auth/auth-disabled.spec.ts
pnpm build && pnpm exec vitest run --config vitest.integration.config.ts tests/integration/user-maintenance-auth.spec.ts
pnpm check
```

测试覆盖：只读输出白名单与敏感字段不泄露、SQL 参数化 / 注入字符串未命中、禁用列存在 / 缺失兼容、活跃会话 `now` 注入、空列表 / 未找到、WAL / sidecar 临时快照不改源库（含失败清理与 clean-close WAL 分支）、文本输出控制字符清洗、Unicode 邮箱与大小写歧义 fail-closed、数据库缺失 / `:memory:` / 损坏 / 缺表缺列 fail-closed、参数与只读拒绝、确认契约各分支；禁用 / 启用 / 撤销会话 dry-run 与 apply、幂等、缺失 `disabled` 列 fail-closed、事务失败回滚、任务 / 附件计数不变、用户 / 会话 / 其他用户隔离；重置密码 dry-run / 缺 `--password-stdin` / 缺确认 / 短密码拒绝且不读密码、哈希更新与新建 credential account、重复重置、事务回滚、密码不进入日志 / 错误 / JSON；软删除保留用户与任务 / 附件并可 `enable` 恢复、`--purge` / `--anonymize` 拒绝；better-auth 旧库迁移补 `disabled` 列与登录 / 会话拦截；真实服务集成层验证旧 cookie 401、禁用无法登录、启用后可重新登录与任务保留、撤销会话后旧 cookie 失效、重置密码后旧密码 / 旧会话失效且新密码可登录。安全审计摘要见 [2026-12-25-security-user-maintenance-cli.md](../audits/2026-12-25-security-user-maintenance-cli.md)、[2026-12-26-security-user-maintenance-disable.md](../audits/2026-12-26-security-user-maintenance-disable.md) 与 [2026-12-26-security-user-maintenance-password-delete.md](../audits/2026-12-26-security-user-maintenance-password-delete.md)。
