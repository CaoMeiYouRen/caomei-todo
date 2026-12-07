# M2 提醒验收记录

> 版本：v1.0 │ 日期：2026-12-07 │ 阶段：M2 提醒（已归档）
> 关联：[里程碑 M2](../design/04-roadmap.md#5-m2-提醒) · [M2 归档](../plan/archive/todo-archive-phases-m2.md) · [提醒架构](../design/02-architecture.md#7-提醒引擎)

## 1. 结论

**M2 已归档（有边界）。** 用户于 2026-12-07 确认 10 条提醒样本，并明确授权在下列门禁未关闭的情况下归档；归档记录见 [M2 归档](../plan/archive/todo-archive-phases-m2.md)。

- **G-M2-1**：V10 双实例已有自动化证据；V2 连续 72 小时记录尚未运行，遗留登记为 [Backlog B17](../plan/backlog.md)。
- **G-M2-2**：容器 Chrome 的 Web Push 订阅被系统通知服务拒绝，真实桌面 Chrome 端到端尚未执行，遗留登记为 [Backlog B18](../plan/backlog.md)。
- **G-M2-3**：通过。10 条样本 S01–S10 已于 2026-12-07 经用户确认锁定。
- **G-M2-5**：尚未做真实通道发送，遗留登记为 [Backlog B19](../plan/backlog.md)。
- **E1**：用户选择先用 1–2 周再决定，复评登记为 [Backlog B20](../plan/backlog.md)。

因此 M2-A1 / M2-A5 仍不记为「通过」；**归档不等于门禁通过**，M3 不得把上述未验证项当作已完成依赖。

## 2. 验证环境与命令

| 项目 | 结果 |
| --- | --- |
| `pnpm check` | 通过：AI 资产、ESLint、Stylelint、Markdown、typecheck、156 个单测、构建 |
| `pnpm test` | 25 个测试文件、156 个用例通过 |
| `tests/unit/reminders/sample-rules.spec.ts` | 10 条抽查样本全部通过（S01–S10），2026-12-07 经用户确认锁定 |
| `pnpm test:e2e` | 55 passed / 18 skipped；提醒 CRUD 覆盖 4 个浏览器项目，设置页覆盖 Chromium / Firefox / mobile-chromium，WebKit 设置页用例跳过 |
| `pnpm test:visual` | 3 passed；提醒卡片 320 / 390 / 768 / 1024 / 1440 亮暗 10 张，设置页 390 / 1440 亮暗 4 张 |
| `pnpm reminder:soak` 短时烟测 | 通过：preview 实例 + `SOAK_HOURS=0.0002` 得到 1 次 200 与 JSONL 记录；72 小时记录未运行 |
| 数据库 | 测试使用 SQLite 内存库与 WAL 临时库；无真实 VAPID / 外部通道凭据 |
| 浏览器 | 尚未执行 Chrome 手机端模拟通知 |

## 3. 验收对照

| 编号 | 结论 | 证据 / 说明 |
| --- | --- | --- |
| M2-A1 | 未验证 | 待 Chrome 手机端模拟：订阅 → 测试提醒 → 点击打开任务 → ack；真机锁屏与到达率列为 M4 遗留 |
| M2-A2 | 通过（单元） | `tests/unit/reminders/tick.spec.ts`：已发送 fire 不再扫描；终态不可再 claim |
| M2-A3 | 通过 | `tests/unit/reminders/dual-instance.spec.ts`：两个独立连接并发，只投递一次；`tick.spec.ts` 并发用例同样通过 |
| M2-A4 | 通过（单元） | `tests/unit/reminders/reminders-service.spec.ts`：第二通道晚 `escalate_after_seconds`，ack 后取消；`tests/unit/push/external.spec.ts`：4xx 不重试、5xx 可重试，18 类通道均可分发 |
| M2-A5 | 部分 | `tests/unit/push/webpush.spec.ts`：payload 不含任务标题；提醒卡片 10 张亮暗视觉基线；尚无锁屏截图 |
| M2-A6 | 通过（单元） | `tests/unit/push/webpush.spec.ts`：404 删除；连续 5 次失败禁用；`tests/unit/push/subscriptions.spec.ts`：30 天未续订清理 |

## 4. 门禁与验证

| 编号 | 状态 | 证据 / 待办 |
| --- | --- | --- |
| G-M2-1 / V10 | 通过 | 双实例测试：同一 fire 仅一次投递 |
| G-M2-1 / V2 | 部分 | 短时烟测通过；72 小时记录需要持续运行的实例与 `CRON_SECRET`；`docker-compose.yml` 已含每分钟 cron 容器 |
| G-M2-2 | 未通过（环境限制） | 已在 Google Chrome 158 + Xvfb 手机视口尝试：通知权限为「已授权」，但 `pushManager.subscribe` 返回 `Registration failed - permission denied`；容器无系统通知服务。保留 opt-in 脚本 `playwright.push.config.ts` 与 `tests/e2e/push-emulation.spec.ts`，需在真实桌面 Chrome 运行 |
| G-M2-3 | 通过（用户确认） | S01–S10 已由 `sample-rules.spec.ts` 自动化；用户于 2026-12-07 确认全部保留，见 [归档 §2.1](../plan/archive/todo-archive-phases-m2.md#21-提醒规则抽查候选) |
| G-M2-5 | 待执行 | 飞书 / Server 酱 / 邮件 / ntfy 任一真实通道发送 |
| E1 | 暂缓 | 用户于 2026-12-07 选择先用 1–2 周再决定；对比维度见 [E1 草案](./2026-12-07-m2-exit-review.md)，复评前不作通过依据 |

## 5. 已验证能力

- `reminders` / `reminder_fires` 模型、30 天物化、三类锚点、全天当地 09:00、DST 用例。
- 内部 tick、`CRON_SECRET`、条件 claim、失败退避、sending 超时回收、90 天清理、30 天订阅清理。
- Web Push 订阅、独立 `/push/` scope 的 Service Worker、点击打开任务并 ack、404 / 410 清理。
- 外部通道 AES-256-GCM 密文存储、push-all-in-one 18 类通道（飞书 / 钉钉 / 企业微信 / Telegram / Discord / Server 酱 / 邮件 / ntfy / Qmsg / PushPlus / PushDeer / 息知 / iGot / WxPusher / OneBot / WPush 等）、按通道顺序升级；配置校验覆盖必填、数字（拒绝布尔）、URL、邮箱与下拉取值。
- 重建 `notification_channels` 表时先删除旧索引再重建，迁移测试断言 `idx_channels_user` 仍存在。
- 任务详情提醒卡片、设置页通道配置、测试提醒与投递记录、每日 `tasks.md` 镜像。

## 6. 未覆盖边界与残余风险

1. 没有真实 Android / iOS 设备：锁屏样式、系统通知权限、到达率未验证。
2. 没有真实 VAPID 订阅：Web Push 只在 mock 与 payload 层验证；容器 Chrome 的 push registration 被系统通知服务拒绝，尚未在真实桌面 Chrome 验证。
3. 没有真实外部通道凭据：push-all-in-one 只在 mock 层验证。
4. 没有 Chrome 手机端模拟：M2-A1 / M2-A5 不能判通过。
5. 没有 72 小时 soak：cron 漏触发、进程重启、SQLite 锁竞争未长期验证。
6. UI 视觉审计已有覆盖：提醒卡片 320 / 390 / 768 / 1024 / 1440 亮暗，设置页 390 / 1440 亮暗；见 [M2 UI 审计](./2026-12-06-ui-m2.md)。设置页 320 / 768 / 1024 与 200% 缩放仍未逐一截图。
7. 没有 E1：无法确认是否应继续自研而非转向 Vikunja。

## 7. 遗留与下一步

M2 已归档；以下事项不再阻塞 M2，按 Backlog 单独推进：

1. ~~用户确认 10 条提醒规则样本。~~ 已完成（2026-12-07）。
2. **B17**：启动部署实例，执行 `pnpm reminder:soak` 并保留 72 小时日志。
3. **B18**：在**有系统通知服务的桌面 Chrome**运行 `playwright.push.config.ts`，完成订阅与测试提醒。
4. **B19**：用真实外部通道发送一条测试提醒。
5. **B20**：2026-12-21 前完成 E1 复评；结论只影响退出方案。
6. M3 规划已登记，见 [当前阶段待办](../plan/todo.md)。

## 8. Review Gate

> audit-depth：`standard`（待提交批次全量 + 高风险区域定点核查）

**结论：待提交批次 Pass；M2 阶段整体仍不通过（受 §4 门禁约束）。**

- 范围：`server/database/migrations/rebuild-notification-channels.ts`、`shared/channels/registry.ts`、`tests/unit/database/migrations.spec.ts`、`tests/unit/push/external.spec.ts`、`pages/settings.vue`、`components/reminder-card.vue`。
- 已核查：18 类通道映射逐项对照 `push-all-in-one@4.7.3` 类型定义；测试发送接口要求登录并按用户查询通道；Zod 限定配置值为 string / number / boolean；迁移重建后 `idx_channels_user` 索引保持，表结构与原表一致。
- 发现与处理：
  - blocker：无。
  - warning：迁移重建表前未删除同名索引，SQLite 会因索引名冲突失败 → 已补 `DROP INDEX IF EXISTS` 并加断言。
  - warning：提醒卡片样式与 caomei-ui 同特异性、依赖加载顺序 → 已提高选择器特异性，见 UI-M2-9。
  - warning：`down()` 为空操作，回滚不会恢复旧 CHECK；已在代码注释说明，回滚前应使用备份。
  - suggest：18 类通道单测为 mock 级分发冒烟，未逐类断言构造参数；后续可补。
- 复查基线：上述 6 个文件 + `pnpm check` + `pnpm test:visual` + `pnpm test:e2e` 全绿。
