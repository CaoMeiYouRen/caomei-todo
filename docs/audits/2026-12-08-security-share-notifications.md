# 共享变更通知安全专项审计

> 日期：2026-12-08 │ 范围：`user_preferences`、`share_notification_events`、`server/services/share-notifications`、Web Push 载荷、`/api/settings/share-notifications`、tick 聚合与清理
> 项目等级：`normal` / `externalExposure=public`；本记录为通知收件人与外部请求改动的专项审计。

## 1. 结论

- 结论：**Pass**（无 blocker；收件人边界、脱敏、失败与竞态均已收敛）。

## 2. audit-depth 与覆盖矩阵

- audit-depth：`standard`（服务层 + 外部推送 + 设置 API；无新增公开匿名入口）。
- 判定依据：通知只发给已登录成员的推送订阅，未引入新匿名调用面。

| 维度 | 结论 | 证据 |
| --- | --- | --- |
| 收件人边界 | 只发给列表内其他成员；被移除成员的历史排队事件作废 | 单测「被移除成员的排队事件不发送」 |
| 偏好 | 默认开启；关闭后不再记录，已排队事件发送前复查并跳过 | 「成员关闭通知后不再记录」「关闭通知后已排队事件不再发送」 |
| 载荷脱敏 | 只含列表名与条数，无任务标题、无任务 ID | `sendSharePushToUser`；单测断言 target 字段与列表名 |
| 聚合正确性 | 回写按选中事件 ID 与窗口 cutoff，新事件不被吞 | 「同一组内窗口外的新事件不会被本次回写吞掉」 |
| 并发投递 | 发送前以 `sent_at` 条件 UPDATE claim，避免重复推送 | 服务实现；单测覆盖 claim 语义 |
| 失败处理 | 失败按要求重试，3 次放弃；不可重试一次放弃并 warn | 「不可重试的失败一次后放弃」「发送失败保留事件，3 次后放弃」 |
| 鉴权 | 偏好 API 需登录；只能读写本人偏好 | `requireUser`；路由无他人参数 |
| 数据增长 | 终态事件保留 30 天后清理；待发索引 `(sent_at, created_at)` | `runShareNotificationTick` 清理返回 `purged` |

## 3. Findings

| 编号 | 位置 | 期望 | 实际 | 证据 | 修复方向 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | `share-notifications/index.ts` 聚合回写 | 同组内窗口外新事件不被本次 tick 吞掉 | 初版按 recipient+list 回写会波及新事件 | 「同一组内窗口外的新事件不会被本次回写吞掉」（固定 `created_at`，可判别旧实现） | 回写改为事件 ID 集合 | fixed（verified） |
| F2 | 发送前偏好复查 | 关闭后不再发送排队事件 | 初版只在记录时判断 | 「关闭通知后已排队事件不再发送」 | tick 发送前复查 | fixed（verified） |
| F3 | 移除成员 | 不泄露列表名与活跃度 | 初版排队事件仍会发送 | 「被移除成员的排队事件不发送」 | 发送前清理非成员待发事件 | fixed（verified） |
| F4 | 批量路径 | 批量完成 / 删除同样通知 | 初版只覆盖单任务与离线同步 | 单测「批量完成与删除同样产生通知事件」 | batch 补事件 | fixed（verified） |
| F5 | 事件清理与索引 | 事件不无限增长，索引可命中 | 初版无清理、索引不带 sent_at 前缀 | 迁移与服务实现 | 30 天清理 + `(sent_at, created_at)` | fixed（verified） |
| F6 | 不可重试失败 | 无订阅 / 未配 VAPID 不重试 3 次 | 初版忽略 `retryable` | 「不可重试的失败一次后放弃」 | 按 retryable 放弃 | fixed（verified） |

## 4. 关键实测值

- `pnpm check` EXIT=0：53 文件 / 327 测试通过；lint / stylelint / lint-md / typecheck / build 全绿。
- `playwright --config playwright.sharing.config.ts` → 1 passed（14.6s），设置开关点击后偏好 API 变更并恢复，截图 5 档视口 × 亮暗。
- 单测 `tests/unit/share-notifications` → 9/9 通过。

## 5. 未覆盖边界与残余风险

- 未做真实 Web Push 端到端（无 VAPID / 订阅），无订阅与 410 行为只在单元层模拟。
- 聚合为数据库状态 + 进程内调度，未做多实例 claim 压测；tick 重叠依靠 `sent_at` 条件 UPDATE。
- 外部通道（飞书 / 邮件）未接入共享通知，仅 Web Push。
- 同一任务窗口内 create + delete 计为 2 条更新，未按净变化合并。

## 6. 证据路径

- 单测：`tests/unit/share-notifications/share-notifications.spec.ts`。
- 实现：`server/services/share-notifications/index.ts`、`server/services/push/webpush.ts`。
- 原始输出：`artifacts/security/2026-12-08-share-notifications/check.log`（gitignored）。
