# 多库可移植性审计（M7.4.1）

> 日期：2026-12-19 │ 对应条目：M7.4.1 │ 范围：数据层、raw SQL、迁移、认证、脚本、测试与部署
> 依据：[技术架构 §5.7](../design/02-architecture.md) · [ADR-002](../design/03-decisions.md) · [规划规范 §6](../standards/planning.md) · [E1 复评结论](../design/14-e1-review.md)

## 1. 结论

- **审计结论：Pass（本审计完成，不替代独立 Review Gate；SQLite 保持默认，不改代码行为）。**
- 本审计只量化 Postgres / MySQL 适配的阻断、边界与工作量；不实现多库、不修改 migration、不切换默认 SQLite。
- 推荐二期顺序：**先 Postgres，后 MySQL**。Postgres 主要阻断在驱动 / 认证、`?` 占位符、事务内 upsert 冲突与测试脚本；MySQL 额外受 TEXT 主键 / 索引、部分索引、`RETURNING`、`CREATE INDEX IF NOT EXISTS`、排序规则等限制。
- 所有方言差异应收敛到 repository / 数据库适配层；当前 48 个 service / api / utils 文件共 291 处 `.query(` 调用直接写 SQL，尚无 repository 层。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`deep`。覆盖全部生产数据访问入口、24 个迁移、认证与配置、备份 / 恢复与测试脚本；只读扫描与实际源码核对，不启动 Postgres / MySQL。
- 版本基线：TypeORM 1.1.4、better-auth 1.7.29、better-sqlite3 13.x、`node:sqlite`（内置）、pnpm 11.28.5。
- 未覆盖边界见 §7：未安装/运行 `pg`、`mysql2` 或数据库实例，未做性能、数据迁移与故障演练。

| 维度 | 覆盖内容 | 证据（源码 / 命令） |
| --- | --- | --- |
| 驱动与连接 | `createDataSource`、环境变量、连接初始化、PRAGMA | `server/database/index.ts:38-98`、`shared/validation/env.ts:22-24` |
| 认证 | better-auth 连接方式与启动期 schema 迁移 | `server/utils/auth.ts:1-28`、`server/plugins/auth.ts:1-11` |
| 迁移与 DDL | 24 个 migration 的表、索引、约束、类型、AUTOINCREMENT、down | `server/database/migrations/*.ts` |
| 业务 raw SQL | 48 个文件 291 处 `.query(`；事务 21 处；RETURNING 18 处 | `server/services/**`、`server/api/**`、`server/utils/**` |
| 类型与查询结果 | 布尔、数值汇总、时间文本、LIKE / 排序规则、affected 返回 | `server/database/entities/*.ts`、`server/services/**` |
| 事务与并发 | 事务边界、先查后写、失败后继续查询、唯一约束冲突处理 | 21 处 `.transaction(` 调用与 `catch` 块 |
| 测试与脚本 | 迁移测试、集成启动、Playwright、备份 / 恢复、E2E 重置、Compose | `tests/unit/database/migrations.spec.ts`、`tests/integration/helpers/boot.ts`、`scripts/**`、`playwright*.ts`、`docker-compose.yml` |
| 客户端 / MCP | MCP server 只走 REST、不直连数据库 | `packages/mcp-server/src/**`、`AGENTS.md` 规则 6 |

## 3. 实测统计

| 指标 | 实测值 | 说明 |
| --- | --- | --- |
| service / api / utils 中 raw `.query(` | 48 个文件 / 291 处 | 所有业务 SQL 均为手写字符串与 `?` 占位符 |
| migration 中 raw `.query(` | 24 个文件 / 120 处 | 全部手写 SQL；`CREATE INDEX IF NOT EXISTS` 36 处 |
| `RETURNING` | 18 处 | 依赖写操作返回行；MySQL 8 不支持 |
| 事务 | 21 处 `.transaction(` | SQLite 单写者语义下运行；Postgres 事务内失败处理需重审 |
| repository 层 | 0 | `getRepository` / `Repository<` 在 `server/` 无使用 |
| 硬编码 SQLite | `type: 'better-sqlite3'`、PRAGMA、`node:sqlite`、脚本 `better-sqlite3` | 见 §4 F1 / F8 |
| 方言关键字 | `AUTOINCREMENT` 1 处、部分索引 1 处、`LIKE ? ESCAPE` 6 处 | 见 §4 F5 / F7 |

## 4. 方言清单与 findings

### 4.1 阻断总览

| 编号 | 维度 | 执行方式 / SQL 现状 | Postgres | MySQL | 估算（人日） |
| --- | --- | --- | --- | --- | --- |
| F1 | 驱动 / 配置 / 认证 | 驱动、DATABASE_URL、PRAGMA、better-auth 均 SQLite 专属 | 阻断 | 阻断 | 2–3 |
| F2 | 参数占位符 | 291 + 120 处 `?`，TypeORM raw query 不转换为 `$n` | 阻断 | 可用 | 2–4 |
| F3 | RETURNING | 18 处 `UPDATE/DELETE/INSERT ... RETURNING` | 可用（需配合 F2） | 阻断 | 1–2 |
| F4 | upsert / 冲突 | 手写 UPDATE-then-INSERT + catch；事务内冲突后继续查询 | 阻断（事务中止） | 阻断 | 1–2 |
| F5 | 类型 / DDL / 索引 | text 主键、部分索引、AUTOINCREMENT、整数布尔、`CREATE INDEX IF NOT EXISTS` | 部分阻断 | 阻断 | 2–4 |
| F6 | 事务 / 并发 | 先查后写、计数上限、去重、唯一约束竞争 | 阻断（READ COMMITTED） | 阻断 | 2–3 |
| F7 | 返回形态 / 语义 | COUNT/SUM 字符串、布尔 0/1、LIKE 大小写、排序规则、金额精度 | 需适配 | 需适配 | 0.5–1 |
| F8 | 测试 / 脚本 / 部署 | SQLite 文件路径、backup/restore、迁移测试、e2e 重置、Compose | 阻断 | 阻断 | 2–3 |
| F9 | 既有遗留 | 附件 / 头像 / 背景本地磁盘；多实例需共享卷 | 需部署方案 | 需部署方案 | 0.5–1（不含存储方案） |

> 合计粗略区间：**Postgres 约 13–23 人日；MySQL 在 Postgres 基础上再加约 4–7 人日**。仅为预研估算，不构成二期工期承诺。

### 4.2 Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `server/database/index.ts:49-68`、`shared/validation/env.ts:22-24`、`server/utils/auth.ts:3,17-19`、`server/plugins/auth.ts:4-11` | 按 `DATABASE_URL` 选择驱动；认证与业务共享连接策略 | 硬编码 `type: 'better-sqlite3'` 与 SQLite PRAGMA；env 只接受 `sqlite://`；better-auth 使用 `node:sqlite`，启动期 `getMigrations` 注释明确仅内置 Kysely 适配器支持 | `server/database/index.ts:38-68`、`shared/validation/env.ts:22-24`、`server/utils/auth.ts:1-28`、`server/plugins/auth.ts:7`、`tests/shared/validation/env.test.ts:35-36` | 引入驱动工厂与 URL 校验（`sqlite://` / `postgres://`）；安装并验证 `pg` 连接池与 better-auth 适配器；确认 schema 迁移入口；保留一期 SQLite 默认 | open（二期前） |
| F2 | 业务 SQL 统一位置 | 业务层不关心占位符方言 | 48 文件 291 处 raw query 全部使用 `?`；另有动态 SQL 拼接（`${table}`、`${fields.join(', ')}`、`IN (${placeholders})`、`LIKE '${CUSTOM_PREFIX}%'`）；已核对已安装 TypeORM 1.1.4 `PostgresQueryRunner.query` 原样传给 `pg`，不会把 `?` 转成 `$n` | `server/services/lists/index.ts:50`、`server/services/tasks/index.ts:134,525,637`、`server/services/list-backgrounds/index.ts:269`、已安装 `node_modules/typeorm/driver/postgres/PostgresQueryRunner.js:186-205` | repository / 查询适配层按方言改写占位符，对动态标识符 / 表名做白名单，或统一改用各驱动支持的方式；补跨库参数测试 | open（阻断 Postgres） |
| F3 | 18 处 RETURNING（`server/services/lists/invites.ts:181,200,283`、`lists/index.ts:290`、`lists/permissions.ts:139,156`、`lists/members.ts:108,162`、`attachments/index.ts:210`、`share-notifications/index.ts:52,171,231`、`tasks/index.ts:220`、`trash/cleanup.ts:91-94`、`preferences/index.ts:96`） | 写操作结果可移植 | SQLite（3.35+）与 Postgres 支持 `RETURNING`；MySQL 8 不支持；业务依赖返回行判断是否命中或统计数量 | 上述行；`server/services/trash/cleanup.ts:91-94` 直接用返回行长度统计清理数量 | 收敛到 repository：先在事务内选择目标 ID 或按影响行数处理；MySQL 用 fallback；不要依赖单条 SQL 的返回行 | open（阻断 MySQL） |
| F4 | `server/services/lists/permissions.ts:129-162`、`preferences/index.ts:82-136`、`tags/index.ts:124-140`、`share-notifications/index.ts:47-66`、`lists/invites.ts:272-296`、`push/subscriptions.ts:47-77`、`ai/idempotency.ts:84-102` | 冲突语义明确且事务内失败可恢复 | 多处先 UPDATE 再 INSERT 并 `catch` 后继续查询；`updateUserSettings` 在事务中调用 `writeSetting`，Postgres 唯一冲突会使事务中止，后续 UPDATE 必失败；错误识别仅覆盖 SQLite / 通用 `duplicate key` 文本 | `server/services/preferences/index.ts:82-85,128-135`、`server/services/tags/index.ts:125-140`、`server/services/lists/permissions.ts:146-162`、`server/services/share-notifications/index.ts:47-66` | 改为显式 upsert（SQLite/Postgres `ON CONFLICT`、MySQL `ON DUPLICATE KEY UPDATE`）或 savepoint / 事务外补偿；统一唯一冲突判别 | open（阻断事务） |
| F5 | `server/database/migrations/create-task-schema.ts:12,26,46,80,94,117`、`create-sync-schema.ts:12`、`add-task-source-uid.ts:11`、全量 `CREATE INDEX IF NOT EXISTS` 36 处 | 表与索引按架构 §5.7 可移植 | 实际迁移仍使用 `text PRIMARY KEY` / text 短列；`idx_tasks_source_uid` 是部分索引（`WHERE source_uid IS NOT NULL`）；`change_log.seq` 用 `AUTOINCREMENT`；布尔列用 `integer`（`enabled` / `done`）并配合 `= 1/0`；未处理 MySQL `CREATE INDEX IF NOT EXISTS` 与双引号标识符差异 | `create-task-schema.ts:10-126`、`create-sync-schema.ts:10-23`、`add-task-source-uid.ts:10-11`、`create-channel-schema.ts:10-24` | 二期迁移按方言分支：ID/短键改 `varchar(n)`、布尔改原生 boolean（或统一整型并改 SQL）、自增交 TypeORM / identity、去部分索引改复合索引；MySQL 去掉 `IF NOT EXISTS` 的索引语句或改用信息模式预检；统一标识符引用 | open（阻断 MySQL） |
| F6 | 21 处事务与写路径 | 并发写入在 Postgres / MySQL 下仍保持不变量 | 多处依赖 SQLite 单写者语义：`ensureDefaultList` 计数后建默认列表（`lists/index.ts:62-80`）；`copyList` 计数上限与写入同事务（`copy.ts:174-188`）；`createTask` 在事务外取 `MAX/MIN(sort_order)`（`tasks/index.ts:255-266`）；`materializeRemindersForTask` 删除后检查再插入（`materialize.ts:240-278`）；`recordOccurrence` 先查后插（`tasks/index.ts:349-364`）；`push/subscriptions.ts:47-77`、`sync/index.ts:117-190` 先查后插；`ai` attempt / assignment 并发依赖唯一索引 | 上述行与 21 处 `.transaction(` 清单；`shared/validation/env.ts` 无隔离级别配置 | 在 repository 层补唯一约束 + 原子 upsert；对计数上限 / 排序边界使用 `SELECT ... FOR UPDATE`、advisory lock 或重试唯一冲突；明确 READ COMMITTED 下的锁策略 | open（阻断并发） |
| F7 | 返回形态与查询语义 | 应用层拿到一致的 number / boolean / 大小写与排序行为 | Postgres `COUNT(*)` / `SUM()` 返回字符串（bigint / numeric），MySQL 也可能返回字符串；代码多处 `Number(...)` 但需全量核对；布尔列返回 0/1 或 true/false 混用；SQLite `LIKE` 对 ASCII 不区分大小写，Postgres `LIKE` 区分；`ORDER BY name/title` 受数据库 collation 影响；`real` 存金额精度不足 | `ai/cost.ts:71-74,79-81,97-99`、`lists/index.ts:114-124`、`search/index.ts:55-75`、`tags/index.ts:258`、`entities/ai-runs.ts` 与 `entities/agents.ts` 的 `real` | repository 统一把计数 / 金额转为 number；布尔统一为 boolean（或统一整型并封住 SQL 比较）；搜索按方言用 `ILIKE` 或 `LOWER`；alpha 排序明确 collation；金额改 `numeric` / `double precision` 并重新评估精度 | open（需适配） |
| F8 | 脚本、测试与部署 | 测试与备份可按数据库类型切换 | `scripts/backup-database.mjs:4`、`restore-database.mjs:4` 直接依赖 better-sqlite3；`reset-e2e-db.mjs:9-12` 只接受 sqlite；`smoke-app.mjs:64`、`docker-smoke.sh:52`、`docker-compose.yml:18` 固定 sqlite URL；`tests/integration/helpers/boot.ts:28`、`playwright.e2e.config.ts:4`、`playwright.sharing.config.ts:5-10` 固定 sqlite；`tests/unit/database/migrations.spec.ts:29,35` 查 `sqlite_master` / `PRAGMA` | 上述行与方法 | 抽象测试数据库工厂与清理脚本；Postgres 使用 `pg_dump` / `pg_restore`、健康检查与独立 schema；Compose 增加可选 profile；CI 草案见 [Postgres 演练方案](../design/15-postgres-rehearsal.md) | open（阻断演练） |
| F9 | `server/database/index.ts:54-67`、`server/utils/auth.ts:17`、`scripts/docker-smoke.sh:52`、`docker-compose.yml:18` | 多实例部署时数据与文件一致 | SQLite 单文件 + 本地附件 / 背景目录；多连接与多实例共享本地卷未设计；认证与业务各开一个 SQLite 连接 | 上述文件 | 二期先明确连接池、共享 / 对象存储方案与迁移期双写策略；不把 SQLite 单机假设带入 Postgres 部署 | open（部署前置） |
| F10 | 架构 §5.7 与实际 schema | 文档清单与迁移一致 | §5.7 要求 ID 用 `varchar(36)`、不用部分索引、自增交 TypeORM；实际迁移仍使用 text 主键、部分索引与 AUTOINCREMENT | `docs/design/02-architecture.md:498-516`、`server/database/migrations/create-task-schema.ts:12-126`、`add-task-source-uid.ts:11`、`create-sync-schema.ts:12` | 登记事实修正（见 [03-decisions](../design/03-decisions.md)）；二期迁移前按清单统一，不以架构草案替代现状 | open（文档已登记） |

## 5. Repository 边界（提案，不实施）

目标：业务服务只表达操作意图，所有方言差异由 repository 与数据库适配层封装；一期 SQLite 行为不变。

- **数据库适配层**（建议 `server/database/dialect.ts` 或 `server/repositories/base.ts`）：
  - 驱动工厂：按 `DATABASE_URL` 选择 `better-sqlite3` / `pg` / `mysql2`；连接池、事务、PRAGMA 仅 SQLite。
  - 查询执行器：占位符改写（`?` → `$n`）、affected 行数归一、计数 / 金额 / 布尔返回归一。
  - 方言能力：`supportsReturning`、`supportsPartialIndex`、`upsertSql`、`identifierQuote`、`likeCaseInsensitive`。
- **repository 拆分**（按聚合，对应现有 raw SQL 集群）：
  - `lists`（列表 / 分组 / 成员 / 邀请码 / 复制）
  - `tasks`（任务 / 步骤 / 标签 / occurrence / 排序）
  - `reminders`（提醒 / fire / tick / materialize / maintenance）
  - `sync`（change_log / client_ops / 幂等）
  - `ai`（agent / assignment / runs / artifacts / audit / mcp_requests）
  - `channels-push`（外部通道 / Web Push 订阅）
  - `attachments-profile`（附件 / 头像 / 背景 / 用户偏好）
  - `auth`（better-auth 适配与用户计数，不混入业务 repository）
- **迁移策略**：保留 24 个已发布 migration 的 SQLite 路径；二期按方言分支新增升级脚本（或 TypeORM schema builder 生成），不在本期改已发布 migration。`change_log.seq` 由 TypeORM / 数据库 identity 生成，业务层不写 `AUTOINCREMENT` / `SERIAL`。
- **边界判据**：service / api 中不得再出现 `RETURNING`、`ON CONFLICT`、`? 1 : 0` 布尔绑定、`LIKE` 大小写假设、数据库错误码文本匹配；跨库测试矩阵覆盖迁移、任务 CRUD、提醒 claim、同步幂等、共享成员 upsert 与回收站清理。

### 5.1 推荐分期与工作量

| 阶段 | 工作包 | 内容 | 估算（人日） |
| --- | --- | --- | --- |
| P0 | 基础设施 | 驱动工厂、env、连接池、better-auth 适配、测试数据库工厂、备份 / 恢复脚本抽象 | 3–6 |
| P1 | 查询适配 | repository 基座与占位符 / affected / 类型归一；RETURNING 与 upsert 收敛 | 4–7 |
| P2 | 并发与迁移 | 21 处事务竞争收口、唯一约束与重试；按方言分支迁移、布尔 / ID / 索引 / 自增 | 4–7 |
| P3 | CI 与演练 | Postgres service、迁移 / 集成 / 核心 e2e 草案、pg_dump / pg_restore 演练 | 2–3 |
| 合计 | Postgres 路径 | 不含 MySQL 专属 DDL / 排序规则 / 无 RETURNING 重写 | 13–23 |
| 追加 | MySQL 路径 | TEXT 主键与索引、部分索引、`CREATE INDEX IF NOT EXISTS`、CHECK 版本、collation、无 RETURNING 重写 | +4–7 |

> 上述为 2026-12-19 的源码静态估算，未含学习 / 评审 / 回归缓冲；不构成二期工期承诺。`better-auth` 的 Postgres 适配器与迁移支持需在 P0 以实际安装版本验证（当前代码注释明确仅内置 Kysely `node:sqlite` 适配器支持）。

## 6. 结论与下一步

1. **SQLite 保持默认**：一期不切换数据库，`DATABASE_URL` 继续默认 sqlite，`docker-compose.yml` 不变。
2. **Postgres 先行**：按 P0 → P1 → P2 → P3 实施；演练方案与草案工作流见 [Postgres 演练方案](../design/15-postgres-rehearsal.md)。
3. **MySQL 后置**：需先完成 F5 / F7 的 DDL、类型与 collation 重写，避免被 TEXT 主键与索引限制卡住。
4. **无代码行为变化**：M7.4.1 只产出报告与事实修正，不改 migration、不改运行时 SQL。

## 7. 未覆盖边界与残余风险

- 未安装 `pg` / `mysql2`，未启动任何数据库实例；所有 Postgres / MySQL 结论来自源码静态核对与已安装 TypeORM 1.1.4 驱动实现，未经真实执行验证。
- 未验证 better-auth 1.7.29 与 Postgres / MySQL 适配器和 `getMigrations` 的实际兼容性；需在 P0 用真实连接验证。
- 未做 SQLite → Postgres 数据迁移、字符集 / collation、时区文本、金额精度与性能基准；未核实 Postgres / MySQL 目标版本（MySQL 暂按 8.0.16+ 假设）。
- 多实例下附件 / 头像 / 背景本地目录的共享存储与锁方案不在本报告范围。
- 仓库当前没有多库实现或测试，因此未执行任何多库运行测试；仅运行文档与规划质量门。

## 8. 证据路径

- 本报告引用的源码路径与行号均为版本库内可复核证据；统计命令可复跑：`grep -rl '\.query(' server/services server/api server/utils --include='*.ts'`、`grep -rn 'RETURNING' server --include='*.ts'`、`grep -rn '\.transaction(' server --include='*.ts'`。
- 已安装驱动实现核对：`node_modules/typeorm/driver/postgres/PostgresQueryRunner.js`、`node_modules/typeorm/driver/better-sqlite3/BetterSqlite3QueryRunner.js`、`node_modules/typeorm/driver/mysql/MysqlQueryRunner.js`（TypeORM 1.1.4）。
- 关联文档：[技术架构 §5.7](../design/02-architecture.md)、[Postgres 演练方案](../design/15-postgres-rehearsal.md)、[E1 复评结论](../design/14-e1-review.md)、[当前阶段待办 §4 M7.4](../plan/todo.md)。
