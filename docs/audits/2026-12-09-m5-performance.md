# M5 共享与附件性能基准

> 日期：2026-12-09 │ 范围：2–5 人共享、人均 1000 任务、权限解析与附件列表
> 结论：**Pass**（NFR-01 p95 < 300ms）

## 1. 方法

- `tests/perf/shared-benchmark.spec.ts`：1 个 owner + 4 个成员（editor / viewer 混合）共享同一列表，1000 条任务；内存 SQLite + 全量迁移，20 轮取样。
- `tests/perf/tasks-benchmark.spec.ts`：单用户 1000 条任务列表查询与载荷体积基线。
- 结果文件：`artifacts/benchmarks/shared-1000-server.json`、`tasks-1000-server.json`（gitignored）。

## 2. 结果

| 操作 | p95 | 预算 |
| --- | --- | --- |
| 成员 `listTasks`（1000 任务） | 8.55 ms | < 300 ms |
| `getTask`（含成员角色 JOIN） | 0.33 ms | < 50 ms |
| `resolveListRole` | 0.11 ms | < 5 ms |
| 单用户列表查询（M4 基线） | < 100 ms | < 100 ms |
| 1000 任务载荷 | < 2 MB | < 2 MB |

- 权限查询：`getTaskAccess` / `listTasks` 每次请求一次角色解析，不按任务数重复查询；无 N+1。
- 附件列表：任务详情按任务一次性查询附件索引，下载为单文件流式响应；未做万级附件压测。

## 3. 未覆盖边界

- 多实例 / Redis、Postgres / MySQL 未验证（一期 SQLite 单实例）。
- 未做 10000 任务或 10 万附件极端量级。
- 未在真实浏览器 + 慢网下测端到端交互延迟。

## 4. 复跑

```bash
pnpm bench:shared
pnpm bench:tasks
```
