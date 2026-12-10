# 列表复制安全专项审计（权限、上限与文件复制）

> 日期：2026-12-09 │ 范围：`POST /api/lists/:id/copy`、复制服务、标签重映射、自定义背景文件复制
> 项目等级：`normal` / `externalExposure=public`。

## 1. 结论

- 结论：**Pass**（无 blocker；权限、上限、SQL 参数化、文件名与事务边界均核验；残余风险见 §5）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（新增写端点 + 文件复制 + 批量数据写入）。
- 判定依据：复制会批量创建列表 / 任务 / 步骤 / 标签关联，并复制本地文件，属于数据写入与资源消耗路径。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 鉴权 | 仅 owner / editor 可复制；viewer 403、非成员 404 | 单测「viewer 403、非成员 404，editor 复制后标签可见」；sharing e2e |
| 归属 | 副本与任务归操作者，不继承成员与 invite | 单测断言 `role=owner`、成员表不复制 |
| 上限 | 复制前统计任务数，>1000 返回结构化 400 `list_copy_limit` | 单测「超过 1000 个任务返回结构化 400」 |
| SQL 注入 | 所有查询参数化；占位符数量由数组长度生成 | 代码审查（`copy.ts`） |
| 文件路径 | 仅复制 `custom:<uuid>.<jpg|png|webp>` 形态，路径经 `resolveBackgroundPath` 限制在背景目录 | 单测自定义背景复制；路径正则 |
| 事务 | 列表 / 任务 / 步骤 / 标签关联单事务；文件失败不阻塞，DB 失败清理新文件 | 代码路径；事务回滚缺口见 §5 |
| 敏感数据 | 不复制附件、提醒、occurrence、成员与邀请 | 单测统计 attachments / reminders / occurrences 均为 0，成员表仅操作者 |
| 同步 | 列表与任务 create 写入变更日志，pull 可物化 | 单测「复制后 pull 的任务 create 变更带可物化 payload」 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `copy.ts` 标签映射 | 共享任务同名标签不触发主键冲突 | 初版按名称映射后重复插入同一关联（复现见 `artifacts/review-gate/2026-12-09-m6-1-2.md`） | 单测「共享任务挂不同 owner 的同名标签时只保留一条关联」 | 同一任务按 tag id 去重 | fixed（verified） |
| F2 | `copy.ts` 源标签 | 不复制已软删除标签 | 初版未过滤 `deleted_at`（复现见审查记录） | 单测「源列表已软删除的标签不会被复制或复活」 | 查询过滤已删除标签 | fixed（verified） |
| F3 | `sync` pull | 复制产生的 task create 可物化 | 初版 payload 为空导致客户端跳过（复现见审查记录） | 单测「复制后 pull 的任务 create 变更带可物化 payload」 | pull 对 task create 补快照 | fixed（verified） |
| F4 | 1000 上限 | 判定后不能再越过上限 | 初版事务外计数 | 代码路径 | 事务内复核计数后写入 | fixed（2026-12-10；多实例写入仍按 §5 复验） |
| F5 | 文件复制 | 进程崩溃不残留孤儿文件 | 文件在事务外写入，崩溃窗口残留 | 代码路径 | 背景目录孤儿对账（提醒 tick，1 小时宽限）+ 副本列表丢失用例 | fixed（2026-12-10，verified：`copy.spec.ts`「复制中断留下的背景文件可被孤儿对账回收」） |

## 4. 关键实测值

- `pnpm vitest run tests/unit/lists/copy.spec.ts`：14 passed（含 1000 边界、同名标签、软删标签、due 兜底、DST、背景文件 +1，以及事务回滚注入、标签竞态、孤儿回收）。
- sharing e2e：viewer 403、非成员 404、editor 201、viewer 界面无复制入口。
- 主 e2e：复制对话框预填、复制后导航、任务 / 步骤 / 标签 / 自定义背景可读。

## 5. 未覆盖边界与残余风险

- 事务回滚已用触发器注入验证；未覆盖真实进程崩溃（kill -9）下的半写事务。
- 并发标签创建用竞态用例验证回退路径；SQLite 单连接无法真正并行事务，Postgres 二期需复验嵌套/并发写。
- 复制过程中列表被删除 / 权限撤销的竞态未覆盖。
- 文件复制在事务外，进程崩溃可能留下孤儿文件。
- 提醒不复制，副本不重新物化提醒（按契约）。

## 6. 证据路径

- 单测：`tests/unit/lists/copy.spec.ts`、`tests/unit/sync/sync-service.spec.ts`
- e2e：`tests/e2e/list-copy.spec.ts`、`tests/e2e-sharing/copy.spec.ts`
- 审查记录：`artifacts/review-gate/2026-12-09-m6-1-2.md`（gitignored）
