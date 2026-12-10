# M6 对齐补完与本机收口验收

> 日期：2026-12-10 │ 阶段：M6 │ 范围：[路线图 §9](../design/04-roadmap.md#9-m6-对齐补完与本机收口)
> 正文与提交索引：[M6 归档](../plan/archive/todo-archive-phases-m6.md)。

## 结论

**通过**：12 / 12 原子条目闭环，8 项阶段验收（M6-A1–A8）均有可复算证据；环境类验收（真机 / 跨机器 / 外部通道 / soak）按门槛 G-M6-6 保留 Backlog。

## 验收矩阵

| 编号 | 验收点 | 证据 | 结论 |
| --- | --- | --- | --- |
| M6-A1 | 背景图、复制、设置、周开始按条目验收；亮暗与窄屏无回归 | 单测 / e2e：backgrounds、list-copy、preferences、task-preferences、calendar；320–1920 亮暗截图 | Pass |
| M6-A2 | viewer 列表与详情无写入口，直接写 API 403 | `tests/e2e-sharing/readonly.spec.ts`；服务层权限单测 | Pass |
| M6-A3 | 离线写被拒可一键回列表，outbox 归零且其他列表保留 | `tests/e2e-sharing/offline-rejection.spec.ts`；`tests/unit/offline/rejection.spec.ts` | Pass |
| M6-A4 | `db:restore` 计数与文件一致，误覆盖被拒绝 | `tests/unit/scripts/restore-database.spec.ts`（10，含换入回滚与路径边界）；`cleanup-backup.spec.ts`（4） | Pass |
| M6-A5 | en-US 服务端错误与 18 类通道表单无中文 | `api-errors-i18n.spec.ts`、`channels-i18n.spec.ts`、`registry-i18n.spec.ts`；`i18n:check` | Pass |
| M6-A6 | F6 焦点切换；200% 缩放无横向滚动与关键截断 | `a11y-keyboard.spec.ts`（F6、720/320/512/960 × 6 路由） | Pass |
| M6-A7 | `pnpm check` 全绿；E2E 与视觉基线通过 | `pnpm check`（75 文件 / 433 测试 + build）；主 e2e 19 passed；共享 e2e 8 spec 通过；`/settings` 视觉基线通过 | Pass |
| M6-A8 | 无未处置 critical / high 安全告警；审计记录归档 | 安全摘要 4 份、UI 摘要 5 份；`audit:docs:check` 通过；依赖告警无新增 | Pass |

## Review Gate

- 12 个条目全部 Pass；M6.1.1、M6.1.2、M6.1.5、M6.2.2、M6.4.1、M6.4.2、M6.4.3 经复审关闭 blocker。
- 各轮记录在 `artifacts/review-gate/`（gitignored）。

## 遗留与载体

- 真机 / iOS / Firefox / WebKit：Backlog B03 / B25。
- 跨机器恢复、72h soak、外部通道实发、第三方 ICS：Backlog B15 / B19 / B27。
- EXIF 剥离、并发上传对账、恢复换入回滚、探针竞态：各专项审计 follow-up。
- Postgres / MySQL / OIDC / S3 / 壳层 / CalDAV：design/04 §10。
