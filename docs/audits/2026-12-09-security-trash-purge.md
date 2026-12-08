# 回收站物理清理安全专项审计

> 日期：2026-12-09 │ 范围：`purgeExpiredTrash`、内部 dry-run 端点、tick 集成与审计日志
> 项目等级：`normal` / `externalExposure=public`；本记录覆盖不可逆数据删除的保留期与可审计性。

## 1. 结论

- 结论：**Pass**（无 blocker；保留期、dry-run、级联计数与审计均已验证）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（服务层物理删除 + 运维端点）。
- 判定依据：删除只由服务端 tick / CRON 触发，无用户直接删除接口。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 保留期 | 默认 30 天，`TRASH_RETENTION_DAYS` 可配置；启动期 env 校验拒绝 0 / 非法值（service 对直接调用回落 30） | 单测「非法保留期回落 30 天」；启动期由 envSchema `.min(1)` 拦截 |
| 审计噪音 | 零清理不写审计 | 代码路径 |
| 未过期 | 未到期的软删除条目不动 | 单测「保留期可配置，未过期数据不动」 |
| 级联 | 过期列表级联清理其任务，`cascadedTasks` 单列计数 | dry-run 与执行计数单测 |
| dry-run | `?dryRun=1` 只读统计，不写库；CRON secret 鉴权 | 单测 + 内部端点 |
| 审计 | 成功清理写 `audit_log`（system / trash_purge，含 cutoff 与计数） | tick 单测 |
| 失败隔离 | 清理或审计失败只告警，不阻塞提醒与其他维护 | 代码路径 |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | 清理入口 | 可预演删除面 | 初版只有执行路径 | dry-run 单测 | 增加 `dryRun` 与内部端点 | fixed（verified） |
| F2 | 成功清理 | 可审计谁在何时删了多少 | 初版只 warn 失败 | tick 单测断言 `trash_purge` | 写 audit_log | fixed（verified） |
| F3 | 级联计数 | 过期列表连带任务可对账 | 初版少报 | 级联计数单测 | `cascadedTasks` | fixed（verified） |
| F4 | 保留期配置 | Docker 可配置 | compose 未转发 | compose 环境变量 | 补 `TRASH_RETENTION_DAYS` / `ATTACHMENT_RETENTION_DAYS` | fixed |

## 4. 关键实测值

- `pnpm check`：58 文件 / 347+ 测试（收尾门禁）；`tests/unit/trash` 与 tick 用例 18/18。

## 5. 未覆盖边界与残余风险

- 未在真实 Docker / 生产 cron 中演练；未压测万级积压与写锁。
- 清理为全局执行，不按 owner 分组；多实例并发 tick 未验证。
- 清理后不可恢复；保留期调整需运维确认。

## 6. 证据路径

- 单测：`tests/unit/trash/cleanup.spec.ts`、`tests/unit/reminders/tick.spec.ts`。
- 实现：`server/services/trash/cleanup.ts`、`server/api/internal/trash/purge.post.ts`。
