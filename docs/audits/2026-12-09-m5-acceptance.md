# M5 共享与打磨验收记录

> 日期：2026-12-09 │ 阶段：M5 │ 结论：**Pass（有边界）**
> 范围与判据：[路线图 §8](../design/04-roadmap.md#8-m5-共享与打磨) │ 归档：[M5 归档](../plan/archive/todo-archive-phases-m5.md)

## 1. 结论

- 15 / 15 原子条目已闭环；M5-A1–A6 均有可复核证据。
- 质量门：`pnpm check` EXIT=0（64 文件 / 364 测试，lint / stylelint / lint-md / typecheck / build）；`i18n:check` 517 / 517；`docs:links:check` 52 个文件；sharing e2e 2 passed；视觉基线 5 passed；共享性能 p95 10.97ms（复跑 8.9–12.1ms）。
- Review Gate：M5 每条目均 Pass；安全 / UI 专项摘要见 `docs/audits/`。

## 2. 验收对照

| 编号 | 判据 | 结论 | 证据 |
| --- | --- | --- | --- |
| M5-A1 | 第二账号可编辑共享清单；viewer 不能改 | Pass | `tests/e2e-sharing/sharing.spec.ts`（editor 写、viewer 403、非成员 404）；`tests/unit/lists/sharing-access.spec.ts` |
| M5-A2 | 移除成员后离线写被拒绝并提示 | Pass | sharing e2e：离线改任务 → 移除成员 → push rejected → 横幅，断言 outbox 归零与“知道了”关闭横幅；`sharing-access` 用例 |
| M5-A3 | 共享清单提醒只发给责任人 | Pass | `tests/unit/lists/assignment.spec.ts`「共享清单的提醒发给责任人」：assignee 优先，未指派回退 owner |
| M5-A4 | 中英文切换无缺失键；日期格式正确 | Pass | `scripts/check-i18n-keys.mjs` 517/517；`tests/unit/i18n/locales.spec.ts`；`tests/unit/i18n/formats.spec.ts`（en 月份缩写 + AM/PM，zh `2026/12/09` 顺序）；`tests/e2e-sharing/i18n.spec.ts`（lang/title/无中文）；en 视觉基线 24 张 |
| M5-A5 | 附件上传 / 下载 / 删除与备份一致 | Pass | `tests/unit/attachments/attachments.spec.ts`；sharing e2e HTTP 闭环；`cleanup-backup.spec.ts` 恢复计数一致 |
| M5-A6 | 共享指派可见；移动列表时清除并提示 | Pass | `tests/unit/lists/assignment.spec.ts`；e2e 指派 + 分配给我；`tests/e2e/batch-trash.spec.ts` 断言移动弹窗提示可见；移动 / 批量移动只清人类指派（ADR-031） |

## 3. 质量门与审计

- 单测 / 集成：64 文件 / 364 测试；关键域覆盖权限、同步、通知、附件、清理、备份、i18n、性能。
- E2E：`playwright --config playwright.sharing.config.ts` 2 passed；视觉基线 `pnpm test:visual` 5 passed。
- 安全专项：`2026-12-08-security-list-sharing.md`、`2026-12-08-security-share-access.md`、`2026-12-08-security-share-notifications.md`、`2026-12-09-security-attachments.md`、`2026-12-09-security-trash-purge.md`；无未处置 critical / high。
- UI 专项：`2026-12-08-ui-sharing.md`（共享 UI / 附件 / i18n）；覆盖 320 / 390 / 768 / 1024 / 1440 × 亮暗与 en 基线。
- 性能：`2026-12-09-m5-performance.md`（5 人 / 1000 任务 p95 10.97ms（复跑 8.9–12.1ms））。

## 4. 已知边界与残余风险

| 项 | 说明 | 载体 |
| --- | --- | --- |
| 真实设备 / iOS | 仅 Chromium 仿真与桌面视图 | Backlog B03 / B25 |
| 多实例 / Redis | 限流、claim、清理均单实例语义 | Backlog B23 |
| 共享通知外部通道 | 目前仅 Web Push；外部通道未接入共享事件 | Backlog B19 |
| 服务端错误消息本地化 | `statusMessage` 仍为中文；en 错误提示可能混中文 | Backlog B31 |
| 外部通道 registry 文案 | 非默认通道字段仍取自中文 registry | Backlog B31 |
| 文件内容嗅探 / 配额 | MIME 仅声明值；无上传配额 | 发布前运维约束（未新增候选） |
| 跨机器恢复 | 备份恢复在新目录单测通过；未跨机器演练 | Backlog B15 |
| viewer 任务详情只读 | `/tasks/:id` 仍可编辑，仅 403 兜底 | Backlog B29 |
| 离线拒绝后引导回列表 | 停留“列表不存在” | Backlog B30 |

## 5. 条目级 Review Gate 索引

> 逐条 Gate 的会话记录未入库（`artifacts/review-gate/` 为临时目录）；本表把每个条目锚定到提交与可复核证据，避免只留一句“均 Pass”。

| 条目 | 结论 | 提交 | 可复核证据 |
| --- | --- | --- | --- |
| M5.1.1 成员与邀请模型 | Pass | `e997da8` | `tests/unit/lists/permissions.spec.ts`、`artifacts/review-gate/2026-12-08-m5-1-1.md` |
| M5.1.2 全 API 权限贯通 | Pass | `d88cb7a` | `tests/unit/lists/sharing-access.spec.ts` |
| M5.1.3 成员管理与共享 UI | Pass | `82c6b5f` | sharing e2e、`2026-12-08-ui-sharing.md` |
| M5.2.1 共享指派 | Pass | `340875c` | `tests/unit/lists/assignment.spec.ts` |
| M5.2.2 共享变更通知 | Pass | `3458dc4` | `2026-12-08-security-share-notifications.md` |
| M5.2.3 共享审计时间线 | Pass | `82f9ffa` | `tests/unit/lists/activity.spec.ts` |
| M5.3.1 附件存储与 API | Pass | `744938d` | `tests/unit/attachments/attachments.spec.ts`、`2026-12-09-security-attachments.md` |
| M5.3.2 附件 UI | Pass | `8f7bdb8` | sharing e2e 附件闭环、`2026-12-08-ui-sharing.md` |
| M5.3.3 备份与清理 | Pass | `507bbd1` | `tests/unit/attachments/cleanup-backup.spec.ts` |
| M5.4.1 i18n 基础设施 | Pass | `6c1cbac` | `tests/e2e-sharing/i18n.spec.ts` |
| M5.4.2 核心文案抽取 | Pass（2 轮） | `85d8c64` | `tests/unit/i18n/locales.spec.ts` |
| M5.4.3 全量键覆盖与视觉基线 | Pass（2 轮） | `a29be42` | `scripts/check-i18n-keys.mjs`、24 张 en 基线 |
| M5.5.1 回收站与附件清理 | Pass | `9cf48d4` | `2026-12-09-security-trash-purge.md` |
| M5.5.2 共享与附件性能 | Pass（2 轮） | `12b2edb` | `2026-12-09-m5-performance.md`、`tests/perf/shared-benchmark.spec.ts` |
| M5.5.3 M5 验收与审计 | Pass（2 轮） | `61bac17` | 本文件、M5 归档 |

## 6. 发布建议

- 可进入 Release 候选；发布前完成真实设备与备份恢复演练，并确认外部通道共享通知是否列为下一阶段必做。
