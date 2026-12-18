# Postgres 演练方案（M7.4.2 草案）

> 版本：v0.1 │ 日期：2026-12-19 │ 对应条目：M7.4.2 │ 状态：草案（未激活、未验证）
> 关联：[多库可移植性审计](../audits/2026-12-19-arch-multi-db.md) · [技术架构 §5.7](02-architecture.md) · [E1 复评结论](14-e1-review.md) · [当前阶段待办 §4 M7.4](../plan/todo.md)

## 1. 目标与边界

- **目标**：给出未来在 CI service 容器上演练 Postgres 迁移与核心 e2e 的可复跑草案，为二期是否启动多库实现提供验证模板。
- **不做什么**：不实现 Postgres / MySQL、不修改 migration、不切换默认 SQLite、不改 `docker-compose.yml`、本阶段不引入 `pg` 依赖（激活前置时再加）、不承诺二期工期；本草案工作流不进入当前 CI 门禁。
- **草案位置**：[`.github/workflows/postgres-rehearsal.yml.draft`](../../.github/workflows/postgres-rehearsal.yml.draft)。后缀为 `.yml.draft`，GitHub Actions 不会加载；只有完成 §3 前置并改名为 `.yml` 后才会生效。

## 2. 草案工作流

- **触发**：仅 `workflow_dispatch`（激活后先手动跑通，再评估是否接入周回归；接入需另行授权）。
- **权限 / 并发**：`permissions: contents: read`；独立 concurrency group，避免与其它回归互相取消。
- **Postgres service**：
  - 镜像：`postgres:17-alpine`（版本待演练时确认）。
  - 凭据：`POSTGRES_DB=caomei_todo_rehearsal`、`POSTGRES_USER=caomei_todo`、`POSTGRES_PASSWORD=caomei_todo_rehearsal_password`（仅 CI 演练库使用，非真实密钥）。
  - 健康检查：`pg_isready -U caomei_todo -d caomei_todo_rehearsal`，10s 间隔、5s 超时、5 次重试。
  - 应用连接：`DATABASE_URL=postgres://caomei_todo:caomei_todo_rehearsal_password@127.0.0.1:5432/caomei_todo_rehearsal`。
- **草案 job**：
  1. `migrate-and-integration`：安装依赖 → 草案 guard（检查 `shared/validation/env.ts` 已支持 `postgres://`，否则快速失败并提示前置未完成）→ 构建 → 启动期迁移与健康冒烟 → 核心集成测试 → 失败时上传日志。
  2. `e2e-smoke`：独立 Postgres service → 构建 → Chromium 安装 → 核心 e2e smoke（登录 / 列表 / 任务）→ 失败时上传 trace 与报告。
- 当前草案中的命令为**待实现接口占位**：`scripts/smoke-app.mjs:64`、`tests/integration/helpers/boot.ts:28`、`scripts/reset-e2e-db.mjs:9-12` 与 Playwright 配置均固定使用 SQLite；完成前置实现时必须一并改为按 `DATABASE_URL` 选择驱动，否则 guard 之后仍会跑错库。

## 3. 激活前置（必须全部完成）

1. **数据层适配**：完成 [多库可移植性审计 §5](../audits/2026-12-19-arch-multi-db.md) 的 P0–P2：驱动工厂与 `DATABASE_URL` 支持、better-auth Postgres 连接与 schema 迁移验证、repository / 占位符适配、RETURNING / upsert / 布尔 / 类型 / 索引 / 自增迁移、21 处事务并发收口。
2. **依赖与锁文件**：安装 `pg`（及类型）并更新 `pnpm-lock.yaml`；确认 `pnpm i --frozen-lockfile` 在 Actions 可用；保持默认路径不引入运行时依赖变更。
3. **测试与脚本**：`tests/integration/helpers/boot.ts`、`scripts/smoke-app.mjs`、`scripts/reset-e2e-db.mjs`、`playwright.e2e.config.ts` 等支持按数据库类型切换；`migrations.spec.ts` 不再直接依赖 `sqlite_master` / `PRAGMA`；备份 / 恢复脚本提供 `pg_dump` / `pg_restore` 分支。
4. **迁移正确性**：至少 1 次在真实 Postgres 空库上顺序执行全部 migration 与 better-auth schema，且重复启动幂等。
5. **激活切换**：将 `.github/workflows/postgres-rehearsal.yml.draft` 改名为 `.github/workflows/postgres-rehearsal.yml`；手动 `workflow_dispatch` 至少通过 1 次；记录证据到 `docs/audits/` 后再决定是否进入周回归。

## 4. 演练步骤与通过判据（未来执行）

| 步骤 | 内容 | 通过判据 |
| --- | --- | --- |
| 1. 空库迁移 | 在 Postgres service 上启动应用，顺序执行全部 migration 与 better-auth schema；再次启动 | 启动不报错；两次启动后 `migrations` 记录不重复；领域表、索引与外键存在 |
| 2. 启动冒烟 | `/api/health`、`/login` 可访问；首用户可注册 / 登录；重启后仍健康 | HTTP 200；重启后不重发已发送提醒（既有冒烟断言迁移到 Postgres） |
| 3. 核心集成 | 运行 `test:integration` 核心链路：任务 / 列表 CRUD、共享成员与邀请码、提醒 claim、同步幂等、回收站清理 | 全部通过；关键计数与 SQLite 基线一致（任务 / 步骤 / 提醒 / 附件索引） |
| 4. 核心 e2e smoke | Chromium 运行 `test:e2e:smoke`（登录 / 列表 / 任务） | 3 条 smoke 全通过；无 SQLite 残留或连接错误 |
| 5. 数据往返 | 准备 SQLite 导出 → 导入 Postgres；`pg_dump` 备份 → 新库 `pg_restore` | 任务 / 列表 / 步骤 / 标签 / 提醒计数一致；健康检查通过 |
| 6. 证据归档 | 工作流日志、失败上传 artifacts、计数快照与结果结论 | 结论写入 `docs/audits/` 并有可复算命令；失败保留日志与 artifacts |

> 提醒：以上步骤均**尚未执行**；在 §3 前置完成前，本表只是验收口径，不是已验证事实。

## 5. 未验证项

| 项 | 当前状态 | 验证方式 |
| --- | --- | --- |
| 草案工作流 | 未在 GitHub Actions 运行；仅本地 YAML 语法解析 | §3 完成后手动 `workflow_dispatch` |
| `postgres:17-alpine` 与 health check | 未启动过该镜像 | CI service 首次演练 |
| 应用支持 `postgres://` | 不支持：`shared/validation/env.ts:22-24` 仅接受 `sqlite://`，测试断言拒绝 Postgres URL | 实现驱动的 P0 与单测 |
| 数据源驱动 | 硬编码 `better-sqlite3` 与 SQLite PRAGMA：`server/database/index.ts:38-68` | P0 驱动工厂 |
| better-auth | `node:sqlite` + 启动期 `getMigrations`（注释：仅内置 Kysely 适配器支持）：`server/utils/auth.ts:3,17-19`、`server/plugins/auth.ts:4-11` | P0 验证 Postgres 适配器与迁移 |
| raw SQL / 方言 | 291 处业务 `.query(`、18 处 `RETURNING`、21 处事务、部分索引、AUTOINCREMENT、布尔整数与 `?` 占位符均未迁移 | 见 [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md) 的 F1–F10 与 21 处事务清单 |
| 测试 / 脚本 / 部署 | `smoke-app.mjs`、集成 boot、e2e 重置、Playwright、备份恢复脚本固定 SQLite；`pg` 未安装 | P3 与 CI 演练 |
| 数据迁移与性能 | 未做 SQLite → Postgres 数据迁移、并发、性能与 collation 实测 | 正式启动二期时单独立项 |

## 6. 激活与回退

- **激活**：完成 §3 全部前置 → 改名为 `.github/workflows/postgres-rehearsal.yml` → 手动 `workflow_dispatch` 跑通 → 归档证据；未经用户授权不自动加入 PR 门禁或周回归。
- **回退**：保持或改回 `.yml.draft` 即可停止触发；不影响默认 SQLite 路径、`docker-compose.yml` 与当前发布链。
- **风险**：如果直接激活而前置未完成，guard 会快速失败并提示；不会改动默认数据库或生产数据。

## 7. 相关文档

- [多库可移植性审计（M7.4.1）](../audits/2026-12-19-arch-multi-db.md)
- [技术架构 §5.7 二期数据库可移植性清单](02-architecture.md)
- [E1 复评结论](14-e1-review.md)
- [当前阶段待办 §4 M7.4](../plan/todo.md)
