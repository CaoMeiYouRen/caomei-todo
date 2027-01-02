# caomei-todo 技术架构

> 版本：v1.18 │ 日期：2027-01-02 │ 关联：[立项文件](00-charter.md) · [需求与验收](01-requirements.md) · [决策记录](03-decisions.md) · [迁移调研](05-migration-microsoft-todo.md) · [caomei-ui 评估](06-caomei-ui-reevaluation.md) · [To Do 对标](07-microsoft-todo-parity.md) · [UI 设计审计](08-ui-design-audit.md)
> 本文描述"准备怎么实现"。任何偏离本文的实现，先补 ADR，再改本文。

## 1. 架构原则

1. **服务端权威**：服务端是唯一事实源；客户端可以离线写入，但合并规则由服务端执行。
2. **单一计算引擎**：提醒、日历、ICS 导出共用同一套重复规则与时区实现，禁止各写一套。
3. **导出是一等公民**：任何核心数据都必须能离开系统（JSON / Markdown / ICS / SQLite 备份）。
4. **薄客户端**：前端不承担定时、推送决策、权限判断；只负责展示、交互、离线缓存。
5. **AI 是 principal，不是外挂**：agent 有独立凭据、状态、预算与审计，但人类仍是最终责任人。
6. **移动壳在应用层**：不把移动专属交互塞进组件库；刚需组件优先反馈上游。
7. **先单实例，再谈扩展**：一期只跑单实例 SQLite；多实例是二期显式选择，不是默认复杂度。

## 2. 系统图

```text
┌──────────────────────────────────────────────────────────────┐
│ 客户端：同一套 Nuxt 4 PWA                                      │
│  Windows(Edge)      Android(Chrome)      Web      iOS(尽力)     │
│  ├ 视图与交互（caomei-ui + 应用层移动壳）                        │
│  ├ IndexedDB 镜像（Dexie）+ outbox 操作队列                      │
│  └ Service Worker：离线壳、推送接收、通知点击                     │
└───────────────┬──────────────────────────────────────────────┘
                │ HTTPS：JSON API + SSE（可选）
┌───────────────▼──────────────────────────────────────────────┐
│ Nitro 服务（单镜像 Docker）                                     │
│  ├ 本地账号 / 会话 / 二期 OIDC                                   │
│  ├ 列表与任务 API、增量同步、搜索                                 │
│  ├ 提醒计算与物化、claim、投递                                   │
│  ├ MCP server（stdio 本地 / HTTP 远程）                          │
│  ├ 导出器：JSON / Markdown / ICS                                │
│  └ 内部任务端点（cron 调用，密钥鉴权）                            │
└───────┬───────────────────────────────┬──────────────────────┘
        │                               │
┌───────▼────────┐            ┌─────────▼──────────────────────┐
│ SQLite（WAL）   │            │ 外部 cron（每分钟）              │
│ 一期唯一数据库   │◄───────────┤ 调用 /api/internal/tick         │
│ /data           │            │ 触发提醒扫描 + 物化扩展           │
└────────────────┘            └────────────────────────────────┘
        │
        ├─ Web Push（VAPID）──────────► 浏览器推送服务
        └─ push-all-in-one ──────────► 飞书 / Server 酱 / 邮件 / ntfy
```

## 3. 技术选型

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 前端框架 | Nuxt 4 + Vue 3 + TypeScript（strict） | 与现有项目一致 |
| 组件库 | caomei-ui `^1.9.2`（`caomei-ui/nuxt`） | 不再引入 PrimeVue；1.9.0 继承 1.8.0 的默认浮层堆栈、中性焦点与移动组件能力，新增 Dialog `maximizable`、Select / AutoComplete `required`、`--caomei-z-global`、DataTable `tableStyle`、Rating 半星 24px 目标并修复 MultiSelect 宽度上限；1.9.1 修复 DataTable 分页回写与 reduced-motion 加载指示；1.9.2 修复 FormItem 标签点击聚焦可见控件与移动端窄屏边界（SelectButton / Slider），无公共 API 变更，见 [评估](06-caomei-ui-reevaluation.md) |
| 样式 | SCSS + BEM，CSS 变量；caomei-ui token | 不使用 Tailwind / UnoCSS；列表主题用列表级变量，不改全局语义色 |
| 状态 | Pinia | 视图状态；持久数据以 IndexedDB 为准 |
| PWA | `@vite-pwa/nuxt` | manifest `display: standalone` |
| 离线 | Dexie（IndexedDB）+ outbox | 起步不引入 SQLite WASM |
| 后端 | Nitro（Nuxt server routes） | Docker 自托管 |
| 校验 | Zod | API 入参与 MCP 入参共用 |
| ORM | TypeORM | 一期 SQLite；二期 Postgres / MySQL，同一套实体 + 方言适配 |
| 数据库 | 一期仅 SQLite（better-sqlite3，WAL）；二期 Postgres / MySQL 可选 | 见 ADR-002 与 §5.7 |
| 密码 | argon2id（不可用时 scrypt） | 只存哈希 |
| 提醒调度 | 外部 cron → 内部端点 | 不用 Nitro `scheduledTasks` 作主路径（experimental） |
| 推送 | `web-push` 4.x（VAPID）+ `push-all-in-one` 4.x | 自有通道库，覆盖飞书 / Server 酱 / 邮件 / ntfy |
| 重复规则 | `rrule`（rrule.js） | 只解析标准 RRULE；存原始规则串 |
| AI / MCP | `@modelcontextprotocol/server` 2.x | 官方 TS SDK 2.x；1.x 的 `@modelcontextprotocol/sdk` 为旧包 |
| 迁移（一次性） | Microsoft Graph v1.0 + MSAL Node / OAuth2 设备码 | 只读 CLI；不进入服务端运行时 |
| 导出 | 自研 ICS / Markdown 导出器 | VTODO 字段映射见 §10 |
| 备份 | 一期 `sqlite3 .backup` / `VACUUM INTO`；二期 `pg_dump` / `mysqldump` | 复用 auto-backup-database |
| 测试 | Vitest + Playwright | 单元 / 集成 / E2E |
| 部署 | Docker + Caddy / Nginx | HTTPS 必需 |

## 4. 运行时与部署拓扑

### 4.1 进程

| 进程 | 职责 | 数量 |
| --- | --- | --- |
| web | Nitro HTTP 服务：页面、API、MCP HTTP | 1（一期单实例；多实例需二期数据库） |
| cron | 每分钟调用 `/api/internal/tick` | 1（宿主 cron 或独立容器） |
| mcp-stdio | 本地 agent 的 stdio 入口 | 按需 |
| db | 一期 SQLite 文件；二期 PostgreSQL / MySQL 容器 | 1 |

### 4.2 卷与环境

| 项 | 说明 |
| --- | --- |
| `/data` | SQLite 文件、附件、导出快照、日志（可选） |
| `NUXT_*` | 运行期配置；数字形态的值必须加引号，避免被 destr 转成 number |
| 密钥 | `SESSION_SECRET`、`VAPID_*`、`ENCRYPTION_KEY`、`CRON_SECRET`、`MCP_TOKEN_PEPPER` |
| HTTPS | Web Push 与 Service Worker 要求安全上下文；localhost 例外 |

## 5. 数据模型

> 一期只实现 SQLite；实体与查询保持可移植，二期再接 Postgres / MySQL（见 §5.7）。时间统一存 **UTC ISO-8601 文本**（`YYYY-MM-DDTHH:mm:ss.sssZ`），在 SQLite 中可直接比较与索引；业务时区另存 IANA 字段（见 ADR-013）。ID 使用 UUIDv7；DDL 中以 `TEXT` 示意，实现时统一用 TypeORM `varchar(36)`（SQLite 同样接受）。
>
> 以下 DDL 是 SQLite 方言草案，用于说明结构；不是二期数据库的迁移脚本。索引涉及的短字段与时间字段，二期按 §5.7 调整为可索引类型。

### 5.0 国际化（ADR-035）

- 官方 `@nuxtjs/i18n`，`no_prefix`，默认 zh-CN，en-US 运行时切换。
- cookie `caomei-todo-locale` 持久化；根组件 SSR 前恢复；`html lang` 随 locale 更新。
- 语言包 `i18n/locales/{zh-CN,en-US}.json`；新文案两语言同步。

### 5.1 账号与会话（better-auth）

认证由 **better-auth** 管理，不再手写 `users` / `sessions` 表与密码哈希：

| 表 | 作用 |
| --- | --- |
| `user` | `id` / `name` / `email` / `emailVerified` / `image` / `createdAt` / `updatedAt` / `disabled`（server-owned，`additionalFields`） |
| `session` | `id` / `token` / `expiresAt` / `ipAddress` / `userAgent` / `userId` |
| `account` | 邮箱密码（`providerId=credential`）与二期 OAuth 绑定、密码哈希 |
| `verification` | 邮箱验证与重置 token |

- schema 由 `better-auth/db/migration` 在启动期应用；不要手写迁移或复用旧 `users` / `sessions`。
- 登录 / 注册 / 退出 / 会话读取统一走 `/api/auth/*`；客户端用 `better-auth/vue`。
- 首用户可用 `pnpm user:create` 创建；`ALLOW_REGISTRATION=false` 时仅首用户可注册，后续注册关闭。
- 实例维护者 CLI 提供用户只读盘点、禁用 / 启用、撤销会话、重置密码、软删除与（2026-12-29 授权）匿名化 / 物理清理（`pnpm user:list` / `user:show` / `user:disable` / `user:enable` / `user:revoke-sessions` / `user:delete` / `user:reset-password`），默认 dry-run + 显式 `--apply --confirm`，不读取密码哈希 / token / 任务正文；禁用用户的会话创建在 `session.create.before` 被拒绝，`session.create.after` 复查禁用状态并删除命中会话 + 抛错以收窄登录 / 禁用并发窗口，既有会话由事务删除；`requireUser` 复用 `isDisabledFlag` 对禁用用户一律 401；`reset-password` 仅从标准输入读新密码并用 better-auth `hashPassword` 更新 / 新建 credential account + 撤销全部会话；`delete` 默认软删除（禁用 + 撤销会话，保留用户 / 任务 / 附件数据）。`delete --anonymize` 仅对已禁用用户执行并保留业务数据、移除身份 / 凭据 / 通知触达数据与头像；`delete --purge` 仅对已禁用用户执行，事务内物理清理自有数据、auth 行与跨用户引用，提交后按明确路径删除附件 / 背景 / 头像文件；两者 `--apply` 必须 `--backup <path>` 并用 `backupDatabase` 先备份，写审计日志。详见 [维护者 CLI 指南](../guides/user-maintenance.md) 与 [ADR-039](03-decisions.md)。
- 头像存 `user.image`，文件落 `AVATARS_DIR`（默认在附件目录的 `avatars/` 下，随附件备份）；上传只接受 JPEG / PNG / WebP，默认上限 5MB（`AVATAR_MAX_SIZE_MB` 可配为 1–20），服务端按文件头嗅探并剥离元数据。
- 登录限流由 better-auth `rateLimit` 处理；会话 cookie 为 HttpOnly / SameSite，HTTPS 下 Secure。
- 二期 caomei-auth OIDC 通过 `account` 表绑定，`user.id` 保持稳定，不重建用户。

### 5.2 列表、任务与步骤

```sql
CREATE TABLE list_groups (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL REFERENCES "user"(id),
  name       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE lists (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL REFERENCES "user"(id),
  group_id   TEXT REFERENCES list_groups(id),
  name       TEXT NOT NULL,
  color      TEXT,
  icon       TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  version    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE list_members (
  list_id        TEXT NOT NULL REFERENCES lists(id),
  principal_type TEXT NOT NULL CHECK (principal_type IN ('user', 'agent')),
  principal_id   TEXT NOT NULL,
  role           TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  deleted_at     TEXT,
  PRIMARY KEY (list_id, principal_type, principal_id)
);

CREATE TABLE list_invites (
  id         TEXT PRIMARY KEY,
  list_id    TEXT NOT NULL REFERENCES lists(id),
  code_hash  TEXT NOT NULL UNIQUE,      -- 邀请码 SHA-256，明文只在创建时返回一次
  role       TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  created_by TEXT NOT NULL REFERENCES "user"(id),
  expires_at TEXT,
  revoked_at TEXT,
  used_at    TEXT,
  used_by    TEXT REFERENCES "user"(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE tasks (
  id                TEXT PRIMARY KEY,
  list_id           TEXT NOT NULL REFERENCES lists(id),
  title             TEXT NOT NULL,
  notes             TEXT,
  status            TEXT NOT NULL DEFAULT 'todo'
                    CHECK (status IN ('todo', 'doing', 'blocked_on_agent',
                                      'awaiting_human', 'done', 'cancelled')),
  importance        INTEGER NOT NULL DEFAULT 0,
  due_at            TEXT,
  due_tz            TEXT,
  scheduled_start   TEXT,
  scheduled_end     TEXT,
  tz                TEXT,
  rrule             TEXT,
  rrule_dtstart     TEXT,
  next_occurrence_at TEXT,
  my_day_on         TEXT,                 -- 日期，如 2026-11-19
  assignee_type     TEXT CHECK (assignee_type IN ('user', 'agent')),
  assignee_id       TEXT,
  context_snapshot  TEXT,                 -- JSON
  acceptance        TEXT,                 -- JSON
  max_attempts      INTEGER NOT NULL DEFAULT 2,
  next_retry_at     TEXT,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  version           INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  completed_at      TEXT,
  deleted_at        TEXT
);

CREATE TABLE task_steps (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES tasks(id),
  title      TEXT NOT NULL,
  done       INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE task_occurrences (
  id            TEXT PRIMARY KEY,
  task_id       TEXT NOT NULL REFERENCES tasks(id),
  occurrence_at TEXT NOT NULL,            -- 该次重复的计划时间（UTC）
  state         TEXT NOT NULL DEFAULT 'done'
                CHECK (state IN ('done', 'skipped')),
  resolved_at   TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  UNIQUE (task_id, occurrence_at)
);

CREATE TABLE tags (
  id       TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES "user"(id),
  name     TEXT NOT NULL,
  color    TEXT,
  UNIQUE (owner_id, name)
);

CREATE TABLE task_tags (
  task_id TEXT NOT NULL REFERENCES tasks(id),
  tag_id  TEXT NOT NULL REFERENCES tags(id),
  PRIMARY KEY (task_id, tag_id)
);

-- 任务或列表被物理清理时附件索引级联删除；文件由维护任务清理（见 ADR-033）
CREATE TABLE attachments (
  id          TEXT PRIMARY KEY,
  task_id     TEXT NOT NULL REFERENCES tasks(id),
  filename    TEXT NOT NULL,
  mime        TEXT NOT NULL,
  size        INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  deleted_at  TEXT
);
```

**关键点**：

- `due_at` 与 `scheduled_start/end` 分开，解决"提醒时间 ≠ 截止时间"的迁移期高频错误。
- **全天任务**：`due_at` 存该时区当地 00:00 对应的 UTC；`due_tz` 保留录入时的 IANA 时区，避免跨时区后日期偏移一天。提醒默认按当地 09:00 触达，可在设置中调整。
- `tz` 用于重复规则展开；`due_tz` 用于全天日期的解释，两者可能不同（例如任务在出差时创建）。
- `assignee_type + assignee_id` 是判别联合，MVP 就留好，避免以后改所有查询与索引。
- `task_occurrences` 记录"本次完成 / 跳过"，支持把重复任务按 occurrence 处理。
- `context_snapshot` 与 `acceptance` 是 JSON 文本，由应用层 Zod 校验。
- `list_members.principal_id` 是多态引用（user / agent），不建外键，由应用层保证一致性。
- 列表成员软删除：`deleted_at` 保留退出记录，重新加入复用原行；owner 以 `lists.owner_id` 为权威，成员行里的 owner 记录用于展示与回填（见 ADR-029）。
- 附件软删除按 `ATTACHMENT_RETENTION_DAYS`（默认 30 天）由 tick 清理并回收孤儿文件；回收站数据按 `TRASH_RETENTION_DAYS`（默认 30 天）物理清理；备份脚本原子打包数据库、附件、背景、独立头像 / 产出物目录与 manifest（行数 / 文件数 / integrity_check，权限 0600 / 0700）。
- 同步变更日志 `change_log` 按 `CHANGE_LOG_RETENTION_DAYS`（默认 90 天）由 tick 分批事务清理过期行并写 `audit_log`（`change_log_purge`）；保留期内与新行不动，旧 cursor 仍按 `410 → snapshot` 契约处理。
- 邀请码只授予 editor / viewer，一次性、可撤销、可过期；库内只存 `code_hash`，明文仅在创建响应中返回一次。已用 / 已撤销 / 已过期邀请保留 30 天后由 tick 清理，每列表未使用邀请上限 10，兑换按用户 + IP 限流。
- 写权限：viewer 只读；editor 可写任务 / 步骤 / 提醒；owner 独占列表元数据、删除与成员管理（见 ADR-030）。共享列表对其他成员按未分组展示，避免泄露 owner 分组。
- SQLite 没有原生布尔类型，DDL 中的 `INTEGER` 布尔字段由 TypeORM 统一映射。

### 5.3 提醒与推送

```sql
CREATE TABLE reminders (
  id                    TEXT PRIMARY KEY,
  task_id               TEXT NOT NULL REFERENCES tasks(id),
  anchor                TEXT NOT NULL CHECK (anchor IN ('due', 'scheduled_start', 'absolute')),
  offset_seconds        INTEGER,          -- anchor 为 due / scheduled_start 时使用
  absolute_at           TEXT,             -- anchor 为 absolute 时使用
  channels              TEXT NOT NULL,    -- JSON: ["webpush","feishu"]，按顺序降级
  escalate_after_seconds INTEGER NOT NULL DEFAULT 300,
  enabled               INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL
);

-- 物化后的"某次提醒在某通道上的一次投递"
CREATE TABLE reminder_fires (
  id            TEXT PRIMARY KEY,
  reminder_id   TEXT NOT NULL REFERENCES reminders(id),
  task_id       TEXT NOT NULL REFERENCES tasks(id),
  occurrence_at TEXT NOT NULL DEFAULT '',  -- 重复任务的该次时间；非重复用空串占位
  channel       TEXT NOT NULL,
  fire_at       TEXT NOT NULL,
  state         TEXT NOT NULL DEFAULT 'pending'
                CHECK (state IN ('pending', 'sending', 'sent', 'failed',
                                 'acked', 'skipped', 'cancelled')),
  attempts      INTEGER NOT NULL DEFAULT 0,
  claimed_at    TEXT,
  sent_at       TEXT,
  acked_at      TEXT,
  last_error    TEXT,
  next_attempt_at TEXT,                   -- 失败退避后的下次可重试时间
  UNIQUE (reminder_id, occurrence_at, channel)
);

CREATE TABLE push_subscriptions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES "user"(id),
  endpoint     TEXT NOT NULL,             -- 原文可能很长，不直接建唯一索引
  endpoint_hash VARCHAR(64) NOT NULL UNIQUE,
  p256dh       TEXT NOT NULL,
  auth         TEXT NOT NULL,
  ua           TEXT,
  created_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  failed_count INTEGER NOT NULL DEFAULT 0,
  disabled_at  TEXT
);

CREATE TABLE notification_channels (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES "user"(id),
  kind             TEXT NOT NULL,         -- 由 shared/channels/registry 校验，覆盖 push-all-in-one 通道
  config_encrypted TEXT NOT NULL,         -- AES-256-GCM
  enabled          INTEGER NOT NULL DEFAULT 1,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

-- 设置页"发送测试提醒"的投递记录；与任务 fire 分开，避免伪造任务
CREATE TABLE reminder_test_logs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES "user"(id),
  channel    TEXT NOT NULL,
  state      TEXT NOT NULL CHECK (state IN ('sent', 'failed')),
  attempts   INTEGER NOT NULL DEFAULT 1,
  last_error TEXT,
  created_at TEXT NOT NULL
);
```

### 5.3.1 共享变更通知

```sql
CREATE TABLE user_preferences (
  user_id    TEXT NOT NULL REFERENCES "user"(id),
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE share_notification_events (
  id           TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL REFERENCES "user"(id),
  list_id      TEXT NOT NULL REFERENCES lists(id),
  task_id      TEXT NOT NULL,
  actor_id     TEXT NOT NULL,
  action       TEXT NOT NULL CHECK (action IN ('create','complete','delete')),
  created_at   TEXT NOT NULL,
  sent_at      TEXT,
  attempts     INTEGER NOT NULL DEFAULT 0
);
```

- 他人对共享任务的 create / complete / delete 为每位已开启通知的成员写事件；自己操作不通知，未开启通知的成员不落事件。
- tick 每 5 分钟聚合一次：同一成员同一列表合并为一条“列表有 N 条更新”，正文不含任务标题；发送失败累计 attempts，3 次后放弃并留告警。
- 默认开启；偏好存 `user_preferences.share_notifications`，设置页可关闭。通道复用 Web Push；外部通道留后续条目。发送前按事件 ID 条件更新 `sent_at` 抢占，终态事件保留 30 天后清理；聚合索引 `(sent_at, created_at)`。

### 5.4 AI 与审计

```sql
CREATE TABLE agents (
  id                 TEXT PRIMARY KEY,
  owner_id           TEXT NOT NULL REFERENCES "user"(id),
  name               TEXT NOT NULL,
  token_hash         TEXT NOT NULL UNIQUE,   -- HMAC-SHA256(token, MCP_TOKEN_PEPPER)
  scopes             TEXT NOT NULL,       -- JSON: ["tasks:read","tasks:write"]
  monthly_budget_usd REAL,
  enabled            INTEGER NOT NULL DEFAULT 1,
  last_used_at       TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  deleted_at         TEXT
);

CREATE TABLE task_assignments (
  id               TEXT PRIMARY KEY,
  task_id          TEXT NOT NULL REFERENCES tasks(id),
  agent_id         TEXT NOT NULL REFERENCES agents(id),
  attempt          INTEGER NOT NULL,
  snapshot         TEXT NOT NULL,          -- 上下文快照 JSON，只追加不更新
  status           TEXT NOT NULL CHECK (status IN ('active','completed','rejected','failed','superseded')),
  rejection_reason TEXT,
  last_error       TEXT,
  next_retry_at    TEXT,
  assigned_at      TEXT NOT NULL,
  finished_at      TEXT,
  UNIQUE (task_id, attempt)
);
CREATE INDEX idx_task_assignments_task ON task_assignments (task_id, attempt);
CREATE INDEX idx_task_assignments_agent ON task_assignments (agent_id, status);

CREATE TABLE ai_runs (
  id          TEXT PRIMARY KEY,
  task_id     TEXT NOT NULL REFERENCES tasks(id),
  agent_id    TEXT NOT NULL REFERENCES agents(id),
  attempt     INTEGER NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('running','succeeded','failed','cancelled')),
  model       TEXT,
  tokens_in   INTEGER NOT NULL DEFAULT 0,
  tokens_out  INTEGER NOT NULL DEFAULT 0,
  cost_usd    REAL NOT NULL DEFAULT 0,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  last_error  TEXT
);

CREATE TABLE task_artifacts (
  id          TEXT PRIMARY KEY,
  task_id     TEXT NOT NULL REFERENCES tasks(id),
  ai_run_id   TEXT REFERENCES ai_runs(id),
  kind        TEXT NOT NULL,              -- url | file | summary | diff
  label       TEXT NOT NULL,
  location    TEXT NOT NULL,
  metadata    TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE audit_log (
  id         TEXT PRIMARY KEY,
  actor_type TEXT NOT NULL,               -- user | agent | system
  actor_id   TEXT,
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  TEXT,
  at         TEXT NOT NULL,
  meta       TEXT
);

CREATE TABLE mcp_requests (
  id                TEXT PRIMARY KEY,
  agent_id          TEXT NOT NULL REFERENCES agents(id),
  tool              TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  request_hash      TEXT NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('pending','succeeded','failed')),
  response          TEXT,
  last_error        TEXT,
  created_at        TEXT NOT NULL,
  finished_at       TEXT,
  UNIQUE (agent_id, tool, client_request_id)
);
```

### 5.5 同步

```sql
CREATE TABLE change_log (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT,   -- 二期：Postgres BIGSERIAL / MySQL AUTO_INCREMENT
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  list_id    TEXT,                                 -- 共享列表按此过滤可见变更
  op         TEXT NOT NULL CHECK (op IN ('create','update','delete','restore')),
  actor_type TEXT NOT NULL,
  actor_id   TEXT,
  at         TEXT NOT NULL,
  payload    TEXT
);

-- 客户端操作幂等：同一 op_id 只执行一次
CREATE TABLE client_ops (
  op_id      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES "user"(id),
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  result     TEXT
);
```

### 5.6 索引

```sql
-- 不使用部分索引：MySQL 不支持 WHERE 条件索引，统一用复合索引 + 查询条件
CREATE INDEX idx_tasks_list_status ON tasks (list_id, status, deleted_at);
CREATE INDEX idx_tasks_due ON tasks (due_at, deleted_at);
CREATE INDEX idx_tasks_next_occurrence ON tasks (next_occurrence_at, deleted_at);
CREATE INDEX idx_tasks_my_day ON tasks (my_day_on);
CREATE INDEX idx_steps_task ON task_steps (task_id, sort_order);
CREATE INDEX idx_fires_due ON reminder_fires (state, fire_at);
CREATE INDEX idx_fires_task ON reminder_fires (task_id, occurrence_at);
CREATE INDEX idx_push_user ON push_subscriptions (user_id, disabled_at);
CREATE INDEX idx_changes_seq ON change_log (seq);
CREATE INDEX idx_changes_list ON change_log (list_id, seq);
CREATE INDEX idx_audit_entity ON audit_log (entity, entity_id, at);
```

### 5.7 二期数据库可移植性清单

一期不写 Postgres / MySQL 适配，但实体与查询必须避免把自己锁死在 SQLite。二期接入前逐条核对：

> 2026-12-19 实测与工作量见 [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md)（M7.4.1）；报告同时列出当前迁移与下表的偏差，本期不修改迁移。

| # | 规则 | 原因 |
| --- | --- | --- |
| 1 | ID / 外键统一 `varchar(36)`（UUIDv7），不用 `text` 做主键 | MySQL 对 TEXT 建索引需要前缀长度，主键不可行 |
| 2 | 短字符串用 `varchar(n)`，长文本才用 `text` | MySQL 的 TEXT 索引限制；SQLite 不校验长度但不受影响 |
| 3 | 不对长文本建唯一索引；需要唯一性时存哈希列（如 `endpoint_hash`） | 推送 endpoint 可能超过 MySQL 索引长度上限 |
| 4 | 不使用部分索引（`WHERE` 条件索引） | MySQL 不支持；用复合索引 + 查询条件替代 |
| 5 | `CHECK` 约束依赖 MySQL 8.0.16+；更早版本会忽略 | 业务校验不能只靠数据库，Zod 仍要做 |
| 6 | 自增主键交给 TypeORM，不在业务 SQL 里写 `AUTOINCREMENT` / `SERIAL` | 三种库语法不同 |
| 7 | 布尔用 TypeORM `boolean`；SQLite 存 0/1 | 避免各库布尔字面量差异 |
| 8 | 时间仍存 UTC ISO 文本；MySQL 用 `varchar(24)` 或 `datetime(3)`，由迁移脚本统一 | 避免驱动时区转换差异 |
| 9 | JSON 存 `text` / `longtext`，应用层 Zod 校验；不依赖数据库 JSON 函数 | SQLite / Postgres / MySQL 的 JSON 能力不同 |
| 10 | 排序规则与大小写：MySQL 默认 collation 常不区分大小写，email 唯一性与搜索需显式统一 | 同一邮箱的大小写变体在 SQLite / Postgres 下可能是两条 |
| 11 | upsert / returning / 窗口函数等方言差异收敛在 repository 层 | 业务层不写数据库方言 |

## 6. 同步协议

### 6.1 拉取

```http
GET /api/sync/pull?cursor=0&limit=500
```

响应：

```json
{
  "cursor": 1280,
  "hasMore": false,
  "changes": [
    { "seq": 1279, "entity": "task", "entityId": "...", "op": "update", "payload": { } }
  ]
}
```

- `cursor` 是上次拉到的最大 `seq`。
- 客户端按 `seq` 升序应用；同一实体多次变更以最后一条为准。
- 删除用 `op=delete`，客户端据此移除本地记录。
- **权限过滤**：pull 只返回当前用户可见的实体（自己的列表 + 共享列表）；共享列表的变更写入同一条日志，但不会泄露给无关用户。
- **搜索**：首版用标题 / 备注 / 标签的 `LIKE` 查询；数据量上来后再按数据库能力加 FTS5 或全文索引，不提前抽象。

### 6.2 推送

```http
POST /api/sync/push
{
  "ops": [
    {
      "opId": "019a...",
      "entity": "task",
      "action": "update",
      "entityId": "019a...",
      "baseVersion": 3,
      "payload": { "title": "买牛奶" }
    }
  ]
}
```

每个操作返回：

| 结果 | 含义 | 客户端处理 |
| --- | --- | --- |
| `applied` | 成功，返回新实体与 version | 更新本地 |
| `duplicate` | `opId` 已执行 | 视为成功，取回结果 |
| `conflict` | 版本落后或字段冲突 | 以服务端为准，把本地改动放入冲突箱 |
| `rejected` | 校验失败 / 无权限 | 提示用户，不重试 |

### 6.3 规则

- **LWW**：以服务端 `version` 为准；整条记录覆盖，不做字段级自动合并。删除优先于更新。
- **幂等**：`opId` 唯一；重复提交返回第一次的结果。
- **离线队列**：客户端按创建顺序提交；失败按指数退避重试；超过 24 小时仍失败的进入"待处理"面板。
- **多端刷新**：页面可见时建立 SSE；不可用时 3 秒轮询 `/api/sync/pull`。
- **本地快照**：Dexie 表 `lists` / `tasks` / `steps` / `outbox` / `meta`；`meta` 存 cursor 与 schema 版本。
- **cursor 过期**：`change_log` 默认保留 90 天（`CHANGE_LOG_RETENTION_DAYS` 可配，最短 7 天、上限 3650 天，非法值回退 90），由提醒 tick 按时间清理过期行并写 `audit_log`（`system / change_log_purge`）；清理失败只告警不阻塞 tick。客户端 cursor 早于最老记录时，`pull` 返回 `410`，客户端改走 `GET /api/sync/snapshot` 全量重拉。
- **操作记录清理**：`client_ops` 保留 30 天，用于重试窗口；更早的重复提交视为新操作。

## 7. 提醒引擎

### 7.1 流程

```text
cron（每分钟）
  → POST /api/internal/tick（CRON_SECRET）
  → 1. 扩展物化窗口：为未来 30 天的重复任务生成 reminder_fires
  → 2. 扫描到期：state='pending' AND fire_at <= now LIMIT 20
  → 3. 逐条 claim：UPDATE ... WHERE id=? AND state='pending'（changes=1 才发）
  → 4. 投递：webpush → 失败 / 未确认 → 下一通道
  → 5. 回写：sent / failed（带退避）/ acked
  → 6. 清理：404/410 删订阅；30 天未续订清理；过期 fire 标记 skipped
```

### 7.2 claim

```sql
-- 1) 选候选：首次发送 + 到退避时间的重试
SELECT id FROM reminder_fires
WHERE (state = 'pending' AND fire_at <= :now)
   OR (state = 'failed' AND next_attempt_at IS NOT NULL AND next_attempt_at <= :now)
ORDER BY COALESCE(next_attempt_at, fire_at)
LIMIT 20;

-- 2) 抢单（必须检查受影响行数为 1）
UPDATE reminder_fires
SET state = 'sending', claimed_at = :now, attempts = attempts + 1, next_attempt_at = NULL
WHERE id = :id
  AND ((state = 'pending' AND fire_at <= :now)
    OR (state = 'failed' AND next_attempt_at IS NOT NULL AND next_attempt_at <= :now));
```

- 这条 `UPDATE` 同时解决重试重复与多实例并发；抢不到就跳过。
- 失败按 `30s × 2^(attempts-1)` 退避，最多 3 次；不可重试错误直接终态。
- `sending` 超时（例如 5 分钟）由下一轮重置为 `failed`；未达上限时写入 `next_attempt_at`，避免永久卡住。

### 7.3 物化规则

| 事件 | 动作 |
| --- | --- |
| 创建 / 修改任务或提醒 | 重新计算该任务未来 30 天的 fire，删除未发送的旧 fire，再插入新 fire |
| 完成某次 occurrence | 取消该 occurrence 的 pending fire；推进 `next_occurrence_at`；预生成下一次 |
| 跳过某次 occurrence | 同上，但记录 `state='skipped'` |
| 删除 / 取消任务 | 取消全部 pending fire |
| 每日维护 | 把物化窗口向后延 30 天；清理 90 天前的已结束 fire；过期 pending 标记 skipped |
| 多通道 | 按 `channels` 顺序生成 fire；第 i 个通道的 `fire_at` 比首个晚 `(i - 1) × escalate_after_seconds` |

### 7.4 重复与时区

- 展开顺序：用 `rrule` 在任务时区 `tz` 内展开 → 得到本地时间 → 转 UTC → 写入 `next_occurrence_at` 与 fire。
- `rrule` 的 `tzid` 依赖运行时的 `Intl`；若 DST 用例不通过，改用 dayjs 的 timezone 插件（或等价库）做本地时间展开，`rrule` 只负责规则序列。
- 夏令时：不存在的本地时间向后顺延 1 小时；重复的本地时间取第一次。必须用单测覆盖 `America/New_York`、`Europe/London`、`Asia/Shanghai`。
- 非重复任务：`occurrence_at` 用空串占位而不是 `NULL`，避免不同数据库对 `UNIQUE` 中 `NULL` 的处理差异导致重复 fire。
- 全天任务：`due_at` 是当地 00:00 对应的 UTC；提醒默认按当地 09:00 计算，不直接使用 00:00。

### 7.5 通道与升级

- `reminders.channels` 是通道顺序；每个通道生成独立 fire 行。
- 主通道发送成功后，不立即发下一通道；后续通道的 `fire_at` 已按 `escalate_after_seconds` 顺延，到点才被 tick 扫描。
- 如果该 occurrence 已有 `acked` 或任务已完成 → 取消后续 `pending` / `failed` fire；ack 也会取消同一 occurrence 中 `fire_at` 更晚的通道。
- 回执：`POST /api/reminders/fires/:id/ack`；通知点击打开任务时上报。
- 接收者：任务是人类时发给 assignee，否则发给列表 owner；assignee 是 agent 时回退到列表 owner。共享列表的其他成员默认不接收。
- 未确认不等于未送达；不能用"发送成功"推断用户已知。

### 7.6 订阅健康

- Web Push 返回 404 / 410：立即删除订阅。
- `endpoint` 原文可能超过索引长度；唯一性用 `endpoint_hash`（SHA-256），原文只用于投递。
- 其他错误：`failed_count += 1`；超过 5 次禁用。
- 每次成功订阅更新 `last_seen_at`；30 天未更新清理。
- 多设备分别记录，不合并。

## 8. 推送实现

### 8.1 Web Push

- 使用 `web-push` 生成 VAPID 密钥；`VAPID_SUBJECT` 用 `mailto:`。
- 主 Workbox Service Worker 仍只负责离线缓存；推送使用独立 `/push-worker.js`，scope 为 `/push/`，由 `pushManager.subscribe` 绑定，避免替换 `generateSW` 产物。
- 前端订阅后 `POST /api/push/subscriptions`；登出时 `DELETE`。
- 通知 payload：

```json
{
  "title": "1 条任务到期",
  "body": "点击查看任务",
  "tag": "task-<id>-<occurrence>",
  "data": { "taskId": "...", "fireId": "...", "url": "/tasks/..." }
}
```

- 默认不显示任务标题；用户可在设置中开启"通知显示任务标题"。
- `tag` 用于同一任务的提醒折叠，避免刷屏。
- **送达边界**：桌面 Web Push 依赖浏览器进程。浏览器完全退出或系统休眠时，通知可能延迟到下次启动 / 唤醒；产品文案必须写明，并用邮件 / 飞书通道兜底。

### 8.2 Declarative Web Push

- 通过 `WEB_PUSH_MODE=standard|declarative|auto` 控制，默认 `standard`。
- `declarative` 仅在 iOS 18.4+ 真机验证通过后启用；验证项：无 Service Worker 时通知显示、点击能打开、权限被撤销后的行为。
- 不把 `declarative` 作为唯一路径；保留标准 Web Push 回退。

### 8.3 多通道

- 使用 `push-all-in-one` 的服务端 API；不支持浏览器订阅管理，Web Push 仍由自己实现。
- 通道注册表 `shared/channels/registry.ts` 定义 18 类通道（飞书 / 钉钉 / 企业微信应用 / 企业微信群机器人 / Telegram / Discord / Server 酱³ / Server 酱 Turbo / ntfy / 邮件 / Qmsg / PushPlus / PushDeer / 息知 / iGot / WxPusher / OneBot / WPush），设置页按注册表动态渲染字段；旧四类 camelCase 配置在投递前做兼容映射。
- 通道配置加密存储（AES-256-GCM，密钥 `ENCRYPTION_KEY`）。
- 发送结果写入 fire 行；失败按通道特性决定是否重试（例如邮件可重试，Webhook 4xx 不重试）。

## 9. AI 与 MCP

### 9.1 状态机

```text
todo ──指派──► blocked_on_agent ──agent 完成──► awaiting_human ──人确认──► done
                     │                              │
                     └──失败 / 超预算──────────────►└──驳回──► blocked_on_agent（新 attempt）
```

- `doing` 保留给人类"正在做"。
- `cancelled` 用于主动放弃，不等于完成。
- agent 不能直接把任务置为 `done`；MCP 的 `tasks_complete` 对 agent 只允许进入 `awaiting_human`（除非任务显式允许自动完成）。

### 9.2 上下文快照

```json
{
  "capturedAt": "2026-11-19T10:00:00.000Z",
  "title": "调研 X 并写一页摘要",
  "notes": "...",
  "steps": ["收集 3 个来源", "写 500 字摘要"],
  "acceptance": [
    { "type": "url", "value": "https://..." },
    { "type": "assertion", "value": "摘要包含结论与风险" }
  ],
  "attachments": ["report.pdf"]
}
```

- 快照默认排除附件正文；疑似密钥、token 的字段在写入前脱敏。
- 指派后任务变更不自动同步给 agent；需要更新时显式"重新指派"，生成新 attempt。
- 每次指派写 `task_assignments`（含快照、attempt、状态），历史不可变；`tasks.assignee_type / assignee_id` 只保留当前负责人。

### 9.3 成本与预算

- 每次运行写 `ai_runs`；`cost_usd` 由模型单价与 tokens 计算，单价表进配置。
- 内置参考单价表（USD / 1M tokens），`AI_PRICING_JSON` 按模型名覆盖；未知模型明确报错，不按 0 计费。
- `monthly_budget_usd`：`null` = 不限额，`0` = 禁止，正数 = 每月 USD 上限；预算按 agent + UTC 自然月统计。
- agent 月度预算超限：拒绝新指派；运行开始前被拦截时，已有任务转 `awaiting_human` 并提示。
- 提供月度汇总接口。

### 9.4 MCP server

- 独立包 `packages/mcp-server`，**不直连数据库**，只通过 REST API 访问；stdio 与 HTTP 共用同一套工具实现。
- 工具固定 7 个（见需求文档），不随意增加；工具越少，模型越不容易选错。
- 鉴权：HTTP 使用 `Authorization: Bearer <agent-token>`；stdio 从环境变量读取 token。HTTP 端点统一挂在 `/mcp`。
- 幂等：`tasks_create` 接收 `client_request_id`；重复调用返回同一任务。
- 提交结果：agent 通过 `tasks_update` 写入 artifacts 并把状态转为 `awaiting_human`；不允许直接 `done`。
- 返回：`tasks_agenda` 直接给结论（今天几条、逾期几条、逾期是哪条），减少模型计算步骤。
- 审计：每次调用记录 actor、工具、参数摘要、结果、耗时；不记录敏感正文。
- 传输：按 2.x 官方 README 实现；实现前核对 transport 名称与初始化方式，不照抄 1.x 示例。

## 10. 日历与互操作

### 10.1 三档

| 档 | 内容 | 里程碑 |
| --- | --- | --- |
| L1 | 应用内日历渲染 due 与 scheduled；不生成 VEVENT | M4 |
| L2 | 有计划时间块时生成派生 VEVENT，用 RFC 9253 关联回 VTODO | M4（需实测） |
| L3 | 与 Google / Outlook 双向同步 | 不做 |

> caomei-ui 的 `Calendar` 是**日期选择**组件，不是事件视图；L1 的"日期 → 事件"只读渲染按官方移动端配方在应用层实现，不改造 `Calendar` 语义。见 [caomei-ui 评估 §5](06-caomei-ui-reevaluation.md#5-剩余缺口与处置)。

### 10.2 ICS 字段映射

| 我们的字段 | VTODO 属性 | 说明 |
| --- | --- | --- |
| `tasks.id` | `UID` | 稳定不变 |
| `title` | `SUMMARY` | 纯文本 |
| `notes` | `DESCRIPTION` | 纯文本，保留换行 |
| `due_at` | `DUE` | UTC |
| `importance` | `PRIORITY` | 高 = 1，普通 = 5 |
| `status` | `STATUS` | `NEEDS-ACTION` / `IN-PROCESS` / `COMPLETED` / `CANCELLED` |
| `rrule` + `rrule_dtstart` | `RRULE` + `DTSTART` | 原始规则串 |
| `reminders` | `VALARM` | 相对触发用 `TRIGGER:-PT15M` |
| `tags` | `CATEGORIES` | 逗号分隔 |
| `completed_at` | `COMPLETED` | UTC |
| `created_at` / `updated_at` | `CREATED` / `LAST-MODIFIED` | UTC |

### 10.3 CalDAV

- 优先级：**先 ICS 导出**，保证"数据能离开"；CalDAV 是加分项，不是 M1/M2 的阻塞项。
- M4 评估两条路：
  1. 自建最小 CalDAV（VTODO only）：`PROPFIND` / `REPORT` / `PUT` / `DELETE`，工作量大但数据在自家库。
  2. 旁挂 Radicale + 同步桥：协议实现成熟，但要处理双向同步与冲突。
- 决策门槛：Thunderbird 与 Apple 提醒至少各测通一个；RFC 9253 关联属性若被忽略，退回 L1。

### 10.4 迁移入口

- 一次性 CLI 读取 Microsoft Graph To Do，输出原始 JSON + 规范化导入包 + 警告；详见 [迁移调研](05-migration-microsoft-todo.md)。
- 只读、本机运行，token 与服务端无关；不进入 cron，也不作为运行时依赖。
- Graph 不可得的项（My Day、列表分组、手动排序、共享成员等）必须写入导入报告，不静默丢失。

## 11. 前端、PWA 与移动

### 11.1 目录

```text
app/
  pages/            # 我的一天 / 列表 / 搜索 / 设置
  components/       # 应用层组件（任务行 / 详情 / 列表头 / 移动壳）
  composables/      # useSync / useOfflineQueue / useMobileShell
  stores/           # Pinia
  styles/           # 列表主题变量、应用级布局与视觉基线
  layouts/
server/
  api/              # REST / MCP / internal
  services/         # recurrence / reminder / export / push
  entities/         # TypeORM
  database/
shared/
  recurrence/       # 前后端共用？仅类型与纯函数
  validation/       # Zod schema
packages/
  mcp-server/
```

### 11.2 PWA

- manifest：`name`、`short_name`、`id`、`start_url`、`display: standalone`、`theme_color`、图标、`shortcuts`（快速添加 / 我的一天）。
- Service Worker：预缓存应用壳；API 请求不缓存；离线导航回退到壳；推送与通知点击处理。
- 首次访问显示"安装"引导；iOS 检测 `navigator.standalone`，在 Safari 标签页中隐藏通知权限入口。

### 11.3 离线

- Dexie 表镜像当前用户可见的列表、任务、步骤、标签。
- `outbox` 记录操作：`opId`、实体、动作、payload、baseVersion、重试次数、状态。
- 触发同步：`online` 事件、页面可见、手动下拉刷新、定时 3 秒轮询（仅在 SSE 不可用且页面可见时）。
- 冲突：服务端返回 `conflict` → 本地保留"冲突副本"并提示；主记录以服务端为准。

### 11.4 移动壳

- 底部导航：`CaomeiTabbar`，条目为我的一天 / 列表 / 搜索 / 设置；`fixed` 吸底，底部内边距叠加 `--caomei-safe-area-bottom`。
- 页头：`CaomeiNavBar`，`sticky` + 默认安全区；返回只抛事件，路由由应用接管。
- 任务操作：`CaomeiActionSheet`（内部为底部 Drawer）；不用桌面右键菜单。
- 列表行：`CaomeiCell` / `CaomeiCellGroup` / `CaomeiList`；设置页、列表选择、详情字段复用。
- 搜索：`CaomeiSearchBar`；清除、取消、提交、空态四条路径由页面处理。
- 滑动操作：`CaomeiSwipeAction` 实现"完成 / 删除 / 收藏"；动作按钮始终在 DOM 中，键盘聚焦自动展开；仍保留详情页可见按钮作为兜底。
- 下拉刷新 / 长列表：`CaomeiPullRefresh` 自身是滚动容器；`CaomeiInfiniteScroll` 只发"到底"信号、不接管滚动；二者不与 `VirtualList` 嵌套。
- 拖拽排序：`CaomeiDragSort`；触屏长按 250ms，桌面原生拖拽，自带键盘上移 / 下移按钮；移动端只从 44×44 手柄进入，排序模式关闭横滑；跨容器拖拽先自测。
- 虚拟列表：1000 条以上且无分组 / 拖拽时用 `CaomeiVirtualList`；插槽根必须单元素，行高与 `item-height` 一致；与 `InfiniteScroll` 二选一。
- 图片预览：附件用 `CaomeiPinchZoom`；真机捏合手感待验收。
- 折叠与选择：已完成分组、详情元信息用 `CaomeiCollapsible`；所属列表 / 指派用 `CaomeiCombobox`（不接受自由文本）。
- 手势优先级：纵向滚动 > 横滑 > 长按拖拽；同一任务行不同时启用横滑与拖拽。
- 滚轮选择：`CaomeiPicker` + `TimePicker` 的 wheel 模式；日期用 `DatePicker`。
- 安全区：消费 `--caomei-safe-area-*` 与 `.caomei-safe-area-*`；只由最底部固定件承担，避免双重留白。
- 触摸目标：关键操作 ≥ 44×44；主按钮用 `size="lg"` 或在触摸密集区加 `data-density="touch"`；24px 命中区只作为下限。
- 页面高度用 `min-height: 100dvh`；输入框字号 ≥16px，避免 iOS 聚焦缩放。

### 11.5 caomei-ui 1.6.0 能力对照

> 1.6.0 已交付 102 个公开组件，移动组件、手势、列表与虚拟列表均已具备，原"移动缺口表"作废。详细评估见 [06](06-caomei-ui-reevaluation.md)。
>
> 2026-12-12 已升级到 1.7.0：新增 PageHeader / NotificationPanel / LanguageSwitcher、`Image` 预览缩放与旋转工具条、模态实例级 `zIndex` 等；本项目本轮只采用实例级 `zIndex` 修复抽屉内弹窗层级，其余能力待评估。
>
> 2026-12-19 已升级到 1.8.0：`Dialog` / `Drawer` / `ConfirmDialog` 默认按打开顺序自动分层，锚定浮层从所属层派生、`Toast` / `Image` 置顶；文本控件默认中性焦点；`InputNumber` 步进按钮宽度动态收缩；`Picker` 默认可见行数改为有界自动（3–7 行）。本项目移除 5 处手动 `z-index` 补丁与字段焦点 token 覆盖，采用默认浮层堆栈与中性焦点，其余能力待评估。
>
> 2026-12-26 已升级到 1.9.1：1.9.0 新增 Dialog 最大化 / 还原、Select / AutoComplete `required`、`--caomei-z-global`、DataTable `tableStyle`、Rating 半星 24px 目标并修复 MultiSelect 宽度上限；1.9.1 修复 DataTable 分页回写与 reduced-motion 加载指示；无破坏性 API。本项目无应用层代码适配，视觉基线 5/5 无变化；见 [UI 审计](../audits/2026-12-26-ui-caomei-ui-1.9.1.md)。
>
> 2027-01-02 已升级到 1.9.2：FormItem 标签点击跳过隐藏控件聚焦可见控件；`SelectButton` 在 ≤768 档超长标签段内折行、`Slider` 在极窄容器轨道最小宽收敛，消除窄屏横向溢出；无公共 props / events / slots / CSS 变量 / 类名变更、无 BREAKING。本项目无应用层代码适配（未使用 FormItem / SelectButton / Slider），视觉基线 5/5 无变化；见 [UI 审计](../audits/2027-01-02-ui-caomei-ui-1.9.2.md)。

| 需求 | 1.6.0 现状 | 本项目处置 |
| --- | --- | --- |
| ActionSheet（任务操作） | `CaomeiActionSheet`，底部面板 + 安全区 + 内部滚动；1.8.0 起支持 `size` / `height` 多档高度 | 直接用；多档高度用 `size` / `height`，特殊形态可用 Drawer 自定义 |
| 底部导航 Tabbar | `CaomeiTabbar` / `TabbarItem`，badge、fixed、安全区 | 直接用 |
| Cell / CellGroup / List | 已有；行高、截断、触摸密度 | 设置页、列表页直接用 |
| Picker / 滚轮日期 | `CaomeiPicker` + `TimePicker` wheel | 直接用；行高与 `--caomei-picker-item-height` 一致 |
| 滑动操作 | `CaomeiSwipeAction`，键盘可展开动作区 | 用；保留可见按钮兜底；排序模式关闭 |
| 下拉刷新 / 无限滚动 | `CaomeiPullRefresh` / `CaomeiInfiniteScroll` | 用；滚动容器由页面提供；二者不与 VirtualList 嵌套 |
| 拖拽排序 | `CaomeiDragSort`，触屏长按 + 44×44 手柄 + 键盘按钮 | 任务 / 步骤 / 列表排序用；跨容器先自测 |
| 搜索栏 | `CaomeiSearchBar` | 直接用 |
| NavBar | `CaomeiNavBar` | 直接用；<1024 合并列表头 |
| 通用虚拟列表 | `CaomeiVirtualList`；单根插槽、固定行高 | 1000 条以上且无分组 / 拖拽时用；分组与拖拽退回分页 |
| 折叠 / 组合框 | `CaomeiCollapsible` / `CaomeiCombobox` | 已完成分组、元信息；列表 / 指派选择 |
| 图片缩放 | `CaomeiPinchZoom` | 附件预览；真机手感待验收 |
| 安全区 | 四个 token + 六个工具类 | 直接用；不要重复叠加 |
| 触摸密度 | `data-density="touch"` 36 / 44 / 52px | 只挂在移动壳或触摸密集区 |
| 空态 / 通知条 | `CaomeiEmpty` / `CaomeiNoticeBar` | 空列表、离线、同步提示用 |
| 日历事件视图 | **无**（Calendar 只做日期选择） | M4 按官方配方在应用层实现只读事件视图 |
| 全屏 Dialog | 1.9.0 起提供 `Dialog maximizable`（最大化 / 还原、安全区、暂停 `breakpoints`） | 当前无全屏场景；需要时直接使用 `maximizable`，移动端仍优先页面或 Drawer，B10 保留 Backlog |
| 列表背景图 | 不是组件能力 | 应用层用列表头 / 背景层 CSS；先纯色，图片 P1 |

**上游策略**：继续"能组合就不新增"。当前真实缺口只剩"日历事件视图"与"虚拟列表 + 拖拽组合"（分组虚拟列表与 ActionSheet 多档高度于 1.8.0 补齐，全屏 Dialog 于 1.9.0 补齐）；若在 3 个页面重复实现且上游 1 个月无响应，再按 ADR-014 的复核条件提 issue，不在应用层复制组件。

### 11.6 To Do 视觉基线

- 目标：功能与层级对齐 To Do，不做像素复刻；视觉细节见 [07 §6](07-microsoft-todo-parity.md)。
- 布局：桌面三栏（侧栏 264 / 列表 480–680 / 详情 360）；≥1280 三栏、1024–1279 两栏、<1024 详情覆盖层、<768 单列 + 抽屉 + Tabbar；<1024 列表头并入 NavBar。
- 颜色：中性底 + 一个主色；重要用 warning、逾期 / 删除用 danger、完成用 success；控件边界用 `--caomei-color-control-border`，装饰分隔线用 `--caomei-color-border`；列表主题只作用于列表头 / 背景，内容区保持中性。
- 任务行：圆形完成、标题、步骤计数、到期 / 提醒 / 重复 / 附件 / 指派、星标；行高 48 桌面 / 52 移动；移动端只保留完成 + 标题 + 到期 + 星标，其余进第二行。
- 详情：标题 → 步骤 → 备注 → 计划（到期 / 提醒 / 重复）→ 组织（列表 / 标签 / 重要 / 我的一天 / 指派）→ 附件 → 删除。
- 主题：亮 / 暗 / 跟随系统；列表纯色 P0、背景图 P1；主题头文字按对比度选色，图片遮罩按实测 35%–60%。
- 状态：空态、骨架、离线 NoticeBar、同步中、错误重试、删除与完成撤销；动效 120–180ms，尊重减少动效。
- 回归：M0 建立任务行、详情、列表头、移动壳四张基线（亮 / 暗、320 / 390 / 768 / 1024 / 1440 / 1920）；caomei-ui 升级后对比。

## 12. 安全

- 认证：better-auth 邮箱 + 密码；密码哈希、会话 token 与登录限流由库管理。
- 会话：better-auth cookie；HttpOnly、SameSite=Lax，HTTPS 下 Secure；改密后可配置撤销其他会话。
- CSRF：使用 better-auth `trustedOrigins` 与同源校验；修改请求继续校验 `Origin` / `Referer`。
- 权限：API 层统一鉴权；列表级角色；agent scope；前端隐藏不等于权限。
- 密钥：只从环境变量读取；频道配置加密；日志脱敏。
- MCP HTTP：必须 HTTPS；按 agent 限流；token 可撤销；不允许匿名。
- AI：快照脱敏；附件正文默认不发送；成本与调用可审计。
- 通知：默认不露内容；用户显式开启才显示标题。
- 迁移：Graph token 只在本机；原始导出与附件放本地 gitignored 目录，导入后按需删除。
- 依赖：启用 Dependabot；高风险告警优先修复；发布前跑 `pnpm audit`。

## 13. 备份与恢复

| 项 | 做法 |
| --- | --- |
| SQLite（一期） | 每日 `sqlite3 .backup`、`VACUUM INTO` 或 better-sqlite3 的 backup API；迁移前额外备份 |
| PostgreSQL（二期） | 每日 `pg_dump`；迁移前额外备份 |
| MySQL（二期） | 每日 `mysqldump`；迁移前额外备份 |
| 导出 | 每日 JSON + Markdown + ICS 到 `/data/exports` |
| 附件 | 与数据库同一批次打包；记录文件索引；删除任务默认保留附件 30 天再清理（可配置） |
| 异地 | 复用 auto-backup-database 推送到 OSS / S3 |
| 保留 | 日备 14 天、周备 8 周、月备 6 个月（可配置） |
| 恢复演练 | 每季度一次；校验任务数、列表数、附件索引与抽样内容 |
| 禁止 | 直接复制 WAL 模式的 `.sqlite` 文件；必须用在线备份命令 |

## 14. 部署

> 可执行步骤、环境变量表、反向代理、备份与升级见[部署指南](../guides/deployment.md)；本节只保留架构约束。

### 14.1 镜像

- 多阶段构建：`caomeiyouren/alpine-nodejs` 构建 + `caomeiyouren/alpine-nodejs-minimize` 运行；构建产物 `.output`。基础镜像当前使用 `latest` tag，生产构建建议按 digest 固定。
- 一期必须保留 better-sqlite3 原生依赖；若镜像裁剪导致无法加载，先修镜像（预编译、保留原生模块），不能靠切数据库绕过——一期没有 Postgres / MySQL 实现。
- 非 root 用户运行；`/data` 可写；附件、头像、列表背景与原始证据目录必须位于 `/data` 挂载卷内（`ATTACHMENTS_DIR` / `AVATARS_DIR` / `LIST_BACKGROUNDS_DIR` / `ARTIFACTS_DIR`）；健康检查 `GET /api/health`。

### 14.1.1 内部维护端点

- `POST /api/internal/tick`：提醒扫描、邀请 / 共享通知 / 附件 / 回收站维护（CRON secret）。
- `POST /api/internal/trash/purge?dryRun=1`：回收站物理清理预演；不带 `dryRun` 时执行删除（CRON secret）。

### 14.2 Compose

```yaml
services:
  server:
    image: ${CAOMEI_TODO_IMAGE:-caomeiyouren/caomei-todo:latest}
    # .env 同时用于 compose 插值与容器环境注入；environment 中的固定值优先
    env_file:
      - .env
    environment:
      APP_URL: https://todo.example.com
      DATABASE_URL: sqlite:///data/caomei-todo.sqlite
      SESSION_SECRET: ${SESSION_SECRET}
      CRON_SECRET: ${CRON_SECRET}
      ALLOW_REGISTRATION: ${ALLOW_REGISTRATION:-false}
      VAPID_SUBJECT: mailto:me@example.com
      VAPID_PUBLIC_KEY: ${VAPID_PUBLIC_KEY}
      VAPID_PRIVATE_KEY: ${VAPID_PRIVATE_KEY}
      # ENCRYPTION_KEY / MCP_TOKEN_PEPPER 等可选密钥由 env_file 注入；
      # 未使用时不要写成空字符串，否则会触发 min 长度校验失败。
      MARKDOWN_MIRROR_PATH: /data/tasks.md
      ATTACHMENTS_DIR: /data/attachments
      AVATARS_DIR: /data/attachments/avatars
      AVATAR_MAX_SIZE_MB: 5
      LIST_BACKGROUNDS_DIR: /data/list-backgrounds
      ARTIFACTS_DIR: /data/artifacts
      ATTACHMENT_RETENTION_DAYS: 30
      TRASH_RETENTION_DAYS: 30
    volumes:
      - ./data:/data
    ports:
      - "3000:3000"

  cron:
    image: curlimages/curl:latest
    environment:
      CRON_SECRET: ${CRON_SECRET}
    entrypoint: ["sh", "-c"]
    command: >
      while true; do
        curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET"
        http://server:3000/api/internal/tick || true;
        sleep 60;
      done
```

生产环境只拉取预构建镜像；本地需要构建时叠加 `docker-compose.build.yml`，产出 `:local` 镜像，不覆盖默认远端 tag。

### 14.3 升级

1. 手动备份数据库、附件、列表背景与 agent 产出物（当前没有内置自动备份，见[部署指南 §6](../guides/deployment.md#6-备份与恢复)）。
2. 拉新镜像。
3. 启动时执行 TypeORM migration；失败则手动回滚镜像并恢复备份。
4. 冒烟：健康检查、登录、创建任务、提醒测试。
5. 若迁移不可逆，保留旧数据卷快照。

## 15. 测试策略

| 层 | 范围 | 工具 |
| --- | --- | --- |
| 单元 | RRULE / 时区 / DST、occurrence 完成、claim、升级、同步合并、ICS 映射、MCP 幂等 | Vitest |
| 集成 | API + SQLite 临时库；二期 Postgres / MySQL 矩阵 | Vitest + 测试容器 / 本地服务 |
| 组件 | 任务项、移动壳、离线状态 | Vitest + Vue Test Utils |
| 视觉 | 任务行 / 详情 / 列表头 / 移动壳；320 / 390 / 768 / 1024 / 1440 / 1920；亮 / 暗 | Playwright 截图基线 |
| 交互 | 快捷键、ActionSheet、DragSort 触屏 + 键盘、Picker | Playwright + 手动 |
| E2E | 登录、CRUD、离线、PWA manifest、导出、冲突 | Playwright（桌面 + 移动视口） |
| 并发 | 两个 worker 抢同一批 fire，只发一次 | 脚本 / 集成用例 |
| 真机 | Android 后台推送、Windows 通知、iOS 主屏 | 手动清单 |
| 第三方 | Thunderbird 读取 ICS / CalDAV | 手动清单 |
| 迁移 | Graph 导出 → 导入的计数、重复规则、附件、警告 | 脚本 + 手动抽查 |

**必须存在的用例**：

- 春季夏令时跳变当天的重复任务不偏移。
- 完成一次重复任务后，下周仍存在。
- 同一 `opId` 提交两次只产生一条记录。
- 两个 worker 并发 claim 同一 fire，只有一个成功。
- 通知默认不包含任务标题。
- 备份恢复后任务数一致。
- 键盘可完成"新建任务 → 设到期 → 加入我的一天 → 完成"。
- 列表主题切换后，逾期 / 危险 / 重要语义色不变，正文对比度 ≥4.5:1。

## 16. 待验证的技术假设

| 假设 | 验证方式 | 截止点 |
| --- | --- | --- |
| better-sqlite3 能稳定打进 Nitro Docker 镜像 | 构建并启动，跑 CRUD 与备份 | M0 |
| caomei-ui 1.6.0 的移动组件可用 | 320 / 390 壳层：ActionSheet / Tabbar / NavBar / Cell / DragSort / SwipeAction / VirtualList | M0 |
| 1000 条任务渲染性能够用 | 冷启动、滚动、完成操作 p95；必要时分页 / InfiniteScroll | M1 |
| 列表主题在亮 / 暗下对比度达标 | 纯色 + 背景图，自动文字色，对比度计算 | M1 |
| 外部 cron + 内部端点足够稳定 | 连续运行 72 小时，检查漏发 / 重发 | M2 |
| Android Chrome 后台推送可靠 | 真机一周，记录到达时间 | M2 |
| iOS 主屏 PWA 可正常使用 | 真机手动清单 | M4 |
| Declarative Web Push 可用 | iOS 18.4+ 真机验证 | M4 |
| MCP SDK 2.x 的 transport 与工具注册方式 | 按官方 README 写最小 server，跑通 stdio + HTTP | M3 |
| CalDAV 客户端对 RFC 9253 的支持 | Thunderbird + Apple 提醒实测 | M4 |
| push-all-in-one 的飞书 / 邮件通道稳定 | 发送测试消息并记录失败率 | M2 |
| Graph 个人账号委托读取与附件下载 | 用真实账号导出 1 个清单 + 1 个附件 | M1 |
| MySQL 8.0.16+ 的方言限制（TEXT 主键、部分索引、CHECK、排序规则） | 二期启动前用空库与导出的数据各跑一次迁移 | 二期 |
