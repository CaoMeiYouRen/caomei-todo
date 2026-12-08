# M5 共享与附件性能基准

> 日期：2026-12-09 │ 范围：2–5 人共享、1000 任务、附件列表、权限解析
> 基准结论：NFR-01 p95 < 300ms 达标；Review Gate 结论以独立审计为准。

## 1. 方法与 audit-depth

- audit-depth：`standard`（服务层查询 + 1000 行夹具；非发布治理）。
- `tests/perf/shared-benchmark.spec.ts`：1 owner + 4 成员（editor / viewer），1000 条任务，每任务 2 步骤 + 1 标签，20% 任务各 5 个附件（共 1000 条附件索引）；内存 SQLite + 全量迁移。
- 100 轮采样，输出 p50 / p95 / max；查询次数通过包装 `dataSource.query` 计数。
- 环境：Linux x86_64 / Node v26.13.1 / better-sqlite3 13.2.0；内存库，单实例。
- 结果文件：`artifacts/benchmarks/shared-1000-server.json`、`tasks-1000-server.json`（gitignored）。

## 2. 覆盖矩阵

| 操作 | 数据量 | p95 | 查询次数 | 预算 | 结论 |
| --- | --- | --- | --- | --- | --- |
| 成员 `listTasks` | 1000 任务 + 步骤 / 标签 | 10.97 ms | 5（精确） | < 300 ms | 达标 |
| `getTask` | 单任务 + 步骤 / 标签 | 0.39 ms | 3（精确） | < 50 ms | 达标 |
| `listAttachments` | 单任务 5 个附件 | 0.27 ms | 2（精确） | < 50 ms | 达标 |
| `resolveListRole` | 5 人共享列表 | 0.10 ms | — | < 5 ms | 达标 |
| 单用户列表（M4 基线） | 1000 任务 | < 100 ms | 未单独计数 | < 100 ms | 达标 |

- 查询次数断言为精确值 `listTasks = 5`、`getTask = 3`、`listAttachments = 2`，防止权限校验下沉为 per-task N+1；计数只包装 `dataSource.query`，走 repository / queryBuilder 的旁路不会被计入。
- 热点结论：本次压测未发现需要生产代码修复的热点；`idx_tasks_list`、`idx_list_members_principal`、`idx_attachments_task` 索引定义存在，查询计划未单独 `EXPLAIN`；权限解析为固定查询数。
- 范围口径：本基准覆盖“多成员共享读路径与附件列表”，不含并发写、多实例与 WAL 锁竞争。

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `listTasks` | 共享成员查询 p95 < 300ms | 100 轮 p95 10.97ms（含步骤 / 标签） | 基准输出 | — | fixed（verified） |
| F2 | `listAttachments` | 附件列表 p95 < 50ms | 0.27ms，查询 2 次 | 基准输出 | — | fixed（verified） |
| F3 | 权限查询 | 无 per-task N+1 | 查询计数 5 / 3 / 2 | 基准断言 | — | fixed（verified） |
| F4 | 并发写 | 多成员并发读写 | 未覆盖，仅共享读路径 | 文档边界 | 后续压测 | deferred |

## 4. 未覆盖边界与残余风险

- 未做并发写与 WAL 锁竞争；SQLite 单写者语义下需单独评估。
- 未覆盖 10000 任务 / 10 万附件、Postgres / MySQL、Windows / WSL、慢网与真实浏览器端到端。
- 附件文件未落盘，只测索引查询；下载吞吐未测。
- 断言固定在默认 `pnpm test` 中，机器差异可能带来抖动（当前余量 >20 倍）。

## 5. 证据路径

- 基准：`tests/perf/shared-benchmark.spec.ts`、`tests/perf/tasks-benchmark.spec.ts`。
- 结果：`artifacts/benchmarks/shared-1000-server.json`（gitignored）。
- 复跑：`pnpm bench:shared`、`pnpm bench:tasks`。
