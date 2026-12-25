# 实例维护者 CLI 指南

> 日期：2026-12-25 │ 范围：M10.1.1（K1.1）只读盘点与安全确认契约；后续 K1.2 / K1.3 将在同一边界下补充禁用 / 启用、撤销会话、重置密码与删除 / 匿名化。
> 相关：[部署指南 §1.4](./deployment.md#14-创建首用户) · [规划规范 §9](../standards/planning.md#9-本项目当前映射) · [安全规范](../standards/security.md) · [安全审计摘要](../audits/2026-12-25-security-user-maintenance-cli.md) · [M10 待办](../plan/todo.md)

## 1. 定位与安全边界

维护者 CLI 面向自托管实例运维者，在**没有 SMTP、没有管理后台**的情况下查看和（后续切片）维护本地账号。当前 M10.1.1 只提供**只读盘点**：

- 仅以只读方式打开 SQLite（不执行 migration、不创建数据库、不写数据库、不访问网络）。
- 只输出用户白名单元数据与会话计数：`id`、`email`、`name`、`emailVerified`、`disabled`、`createdAt`、`updatedAt`、`sessions.active`、`sessions.total`。
- **不读取也不输出**密码哈希、会话 token、verification 值、任务 / 邮件 / 附件正文；不导入应用运行环境或 better-auth 登录逻辑。
- 不读取 `migration/` 真实数据 / 样本 / token；测试仅使用合成 SQLite fixture。
- 破坏性操作（禁用 / 启用、撤销会话、重置密码、删除 / 匿名化）不属于当前切片；CLI 对只读命令显式拒绝 `--apply` / `--confirm`。后续切片必须复用本指南定义的安全确认契约（§4）。

> 红线：项目规定“删除一律软删除 + 可恢复”；默认不物理级联删除任务 / 附件数据。任何变更操作前请先按 [部署指南 §6](./deployment.md#6-备份与恢复) 备份，并核对 [备份与恢复](../design/13-backup-restore.md)。

## 2. 前置条件与数据库选择

- 需要源码仓库与 Node.js / `tsx`（与 `pnpm user:create` 相同；运行时镜像内没有这些脚本）。
- 需要目标实例的 SQLite 文件路径，或环境变量 `DATABASE_URL=sqlite://...`。优先级：
  1. `--database <path>`（SQLite 文件路径或 `sqlite://` URL）；
  2. 环境变量 `DATABASE_URL`；
  3. 仓库根目录 `.env` 中的 `DATABASE_URL`；
  4. 默认 `sqlite://./data/caomei-todo.sqlite`（相对当前工作目录）。
- 不支持 `:memory:`；数据库文件不存在、损坏、缺少 `user` / `session` 表或必要列时 fail-closed 并返回退出码 `2`。
- 建议在实例低峰或停机 / 停止写入时运行。若数据库处于 WAL 模式或存在 `-wal` / `-shm` sidecar，CLI 会复制到权限受限（`0700`）的临时快照后只读打开并在结束后清理（复制 / 打开失败也会清理），避免改写源库 sidecar；但快照是尽力而为，存在并发写入时数据可能非事务一致，进程被强杀时临时目录可能残留，请先停写、使用已备份的数据库文件，或事后清理系统临时目录中的 `caomei-user-inventory-*`。

## 3. 命令与输出

```bash
# 用户列表（文本）
pnpm user:list --database /srv/caomei-todo/data/caomei-todo.sqlite

# 用户列表（JSON，便于脚本 / 审计留档）
pnpm user:list --database /srv/caomei-todo/data/caomei-todo.sqlite --json

# 单用户信息（按 ID 或邮箱，邮箱大小写不敏感）
pnpm user:show --user admin@example.com --database /srv/caomei-todo/data/caomei-todo.sqlite
pnpm user:show --user 01a2adac-7ac3-72c7-baa1-eb59b13388bc --json

# 显式声明只读（与默认行为一致）
pnpm user:list --dry-run

# 帮助
pnpm user:list --help
```

也可直接运行入口脚本：

```bash
pnpm exec tsx scripts/user-maintenance.ts list --database ./data/caomei-todo.sqlite
pnpm exec tsx scripts/user-maintenance.ts show --user admin@example.com
```

### 3.1 输出字段

| 字段 | 说明 |
| --- | --- |
| `id` | 用户 ID（UUIDv7） |
| `email` | 登录邮箱 |
| `name` | 显示名 |
| `emailVerified` | 邮箱验证状态（布尔） |
| `disabled` | 禁用状态（布尔）；当前 better-auth 基础表没有 `disabled` 列时恒为 `false`，存在该列时读取真实值（K1.2 落地持久化字段） |
| `createdAt` / `updatedAt` | 用户记录创建 / 更新时间（ISO 文本） |
| `sessions.active` | 未过期会话数（`expiresAt > 当前时间`；测试可注入 `now`） |
| `sessions.total` | 会话总数 |

- 文本输出：`list` 按 `lower(email)`、`id` 排序，逐行输出 ID / 邮箱 / 显示名 / 禁用状态 / 活跃与总会话 / 创建时间；`show` 输出字段名与值；文本字段中的控制字符 / ANSI 转义会替换为 `?`，避免污染终端，脚本消费建议使用 `--json`。
- JSON 输出：`list` 为 `{ "users": [...], "total": N }`；`show` 为 `{ "user": {...} }`；控制字符由 JSON 转义。
- 查询全部使用参数化 SQL；`show` 支持按 ID 或邮箱查询，邮箱大小写不敏感（支持 Unicode）；若存在多个仅大小写不同的邮箱匹配则 fail-closed 并提示改用用户 ID；未找到时只输出“未找到目标用户”，不回显输入内容。

### 3.2 退出码

| 退出码 | 含义 |
| --- | --- |
| `0` | 成功（含 `--help`、空用户列表） |
| `1` | 参数 / 命令 / 确认拒绝（未知子命令、缺少 `--user`、只读命令带 `--apply` / `--confirm`、空 `--database` 等） |
| `2` | 只读数据源错误（数据库不存在、`:memory:`、损坏、缺少必要表 / 列、查询失败） |
| `3` | `show` 目标用户不存在 |

## 4. 安全确认契约（后续变更命令共用）

当前只读命令拒绝 `--apply` / `--confirm`。后续 K1.2 / K1.3 的变更命令必须遵守以下契约（实现在 `server/services/users/maintenance.ts` 的 `resolveMutationConfirmation`，已有单测）：

- **默认 dry-run**：未提供 `--apply` 时只输出影响预览，不写数据库；`--dry-run` 可显式声明只读；`--apply` 与 `--dry-run` 不能同时使用。
- **显式确认**：`--apply` 必须同时提供 `--confirm <目标用户 ID 或邮箱>`，且 `--confirm` 必须与目标用户 ID 完全一致或与目标邮箱大小写不敏感一致；缺少 / 不匹配直接拒绝（退出码 `1`）。
- **不单独使用 `--confirm`**：未提供 `--apply` 时出现 `--confirm` 直接拒绝。
- **失败不落半成品**：写入切片须在实现中保证事务 / 回滚与备份先行；默认不物理删除任务 / 附件数据，删除 / 清理仅在用户单独授权、先备份、明确保留策略且显式确认时设计。
- 确认 / 错误信息不回显用户输入，日志仅含用户标识与计数，不含密码 / token / 任务内容。

## 5. 验证与证据

```bash
pnpm exec vitest run tests/unit/scripts/user-maintenance.spec.ts
pnpm check
```

测试覆盖：只读输出白名单与敏感字段不泄露、SQL 参数化 / 注入字符串未命中、禁用列存在 / 缺失兼容、活跃会话 `now` 注入、空列表 / 未找到、WAL / sidecar 临时快照不改源库（含失败清理与 clean-close WAL 分支）、文本输出控制字符清洗、Unicode 邮箱与大小写歧义 fail-closed、数据库缺失 / `:memory:` / 损坏 / 缺表缺列 fail-closed、参数与只读拒绝、确认契约各分支。安全审计摘要见 [2026-12-25-security-user-maintenance-cli.md](../audits/2026-12-25-security-user-maintenance-cli.md)。
