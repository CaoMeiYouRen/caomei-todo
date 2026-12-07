# 当前阶段待办

> 版本：v4.2 │ 日期：2026-12-07
> 只登记已获授权启动的当前阶段；准入、双轴、粒度与归档规则见 [规划规范](../standards/planning.md)。已归档阶段只保留在 [待办归档](./todo-archive.md)。

## 当前状态

**M2 提醒：进行中（15 / 17）。** 6 条主线、17 个原子条目，估算 5–8 个工作日；范围与验收以 [路线图 §5](../design/04-roadmap.md#5-m2-提醒) 为准。实现批次已过 Review Gate（`standard`，无 blocker，边界见 [验收 §8](../audits/2026-12-06-m2-acceptance.md#8-review-gate)）；M2.2.4 的 72 小时记录与 M2.6.2 验收待收口。

- 条目组合：17 条全量执行。
- 提醒样本：S01–S10 已于 2026-12-07 经用户确认，见 [§2.1](#21-提醒规则抽查候选)。
- 真机：用桌面 Chrome 手机端模拟替代；真机锁屏与到达率列为 M4 遗留。
- 备份演练：B15 保持 Backlog，不纳入 M2。
- 外部通道：凭据已有，需要时由用户写入环境变量。

## 1. 阶段目标与边界

- **目标**：手机关屏准时收到；桌面在浏览器运行时收到；重启与多实例不重复；只有用户确认才算已读。
- **范围内**：提醒规则与物化、tick + claim、Web Push、多通道降级、回执与订阅健康、每日 Markdown 镜像、测试入口与投递记录。
- **范围外**：系统级全局热键、原生壳、Declarative Web Push 主路径、共享清单的提醒归属（M5）、AI 指派提醒（M3）。
- **M1 遗留**：Graph 迁移（M1-A8）与 Thunderbird 实机（M1-A5）不阻塞 M2；M2 验收时保留原登记，不把未验证项翻为通过。
- **环境要求**：HTTPS（localhost 例外）；`CRON_SECRET`；`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`；`ENCRYPTION_KEY`；至少一个真实推送通道。
- **新增依赖**：`web-push`（4.x）与 `push-all-in-one`（4.x），已在 [架构 §3](../design/02-architecture.md) 与 [ADR-007](../design/03-decisions.md) 登记，许可证为 MIT。

## 2. 启动门槛与待确认

| 编号 | 门槛 | 状态 | 关闭方式 |
| --- | --- | --- | --- |
| G-M2-1 | V2（cron 72 小时）与 V10（双实例 claim）验证通过 | 未开始 | 由 M2.2.4 产出脚本与记录；未通过不进入 M2.6.2 验收 |
| G-M2-2 | 桌面 Chrome 手机端模拟完成端到端提醒 | 已确认（模拟） | 订阅 → 测试提醒 → 点击打开任务 → ack；真机锁屏与到达率列为 M4 遗留，不伪装为真机通过 |
| G-M2-3 | 10 条提醒规则抽查样本经用户确认 | 已确认（2026-12-07） | 样本锁定为 S01–S10，见 [§2.1](#21-提醒规则抽查候选) |
| G-M2-5 | push-all-in-one 至少一个外部通道可用（V8） | 凭据可提供 | 飞书 / Server 酱 / 邮件 / ntfy 任选其一；凭据由用户按需写入环境变量 |
| G-M2-6 | 通知文案与点击语义：单条脱敏计数还是多条聚合计数 | 待用户确认 | 需求 FR-REM-07 示例为聚合计数，M2-A1 要求点击打开对应任务；默认按「单条脱敏计数 + 点击对应任务」，聚合口径留到 M4 评估 |

> G-M2-1 依赖实现产出，安排在 M2.2 收口后执行；它不是开工前置，但属于 M2 退出门槛。G-M2-3 不阻塞 M2.1–M2.5，只阻塞 M2.6.2。B15 备份演练保持 Backlog，不纳入 M2 门槛。
>
> M2.2.4 的双实例测试（`tests/unit/reminders/dual-instance.spec.ts`）与 `pnpm reminder:soak` 脚本已就绪；短时烟测通过，`docker-compose.yml` 已含每分钟 cron 容器。72 小时记录待部署环境运行，G-M2-1 未关闭。

### 2.1 提醒规则抽查候选

> 10 条候选覆盖三类锚点、同一任务多提醒、全天、重复、DST 与多通道；已由 `tests/unit/reminders/sample-rules.spec.ts` 自动化，并于 2026-12-07 经用户确认锁定为 S01–S10，写入 M2 验收记录。编辑 / 删除取消、ack 取消后续、30 天窗口边界与唯一约束由其他单测覆盖，不占这 10 条样本。

| 编号 | 场景 | 输入 | 期望 |
| --- | --- | --- | --- |
| S01 | 相对到期 15 分钟 | 非重复；`due_at=2026-12-21T18:00+08:00`；`anchor=due`；`offset_seconds=-900`；`channels=[webpush]` | `fire_at=17:45` 当地；`occurrence_at=''`；只生成 1 行 |
| S02 | 相对到期 1 天 + 多通道 | `due_at=2026-12-22T09:00+08:00`；`offset_seconds=-86400`；`channels=[webpush,feishu]`；`escalate_after_seconds=300` | 两个通道各 1 行；飞书 `fire_at` 比 Web Push 晚 300 秒；ack 或任务完成后飞书取消 |
| S03 | 相对计划开始 10 分钟 | `scheduled_start=2026-12-21T14:00+08:00`；`anchor=scheduled_start`；`offset_seconds=-600` | `fire_at=13:50`；与 `due_at` 无关 |
| S04 | 绝对时间 | `absolute_at=2026-12-20T14:30+08:00`；`anchor=absolute` | 存 UTC `06:30`；单次；修改任务到期不影响该 fire |
| S05 | 同一任务多提醒 | 同一任务配置 `-1d`、`-1h` 与绝对时间 `14:30` | 3 行按 `fire_at` 排序；互不去重；取消其中一条不影响另外两条 |
| S06 | 全天任务 | `due_tz=Asia/Shanghai`；`due_at` 为当地 `2026-12-21 00:00`；默认全天提醒 | `fire_at=当地 09:00`（UTC `01:00`）；不按 `00:00` |
| S07 | 每周重复 + 本次完成 | `FREQ=WEEKLY;BYDAY=MO;DTSTART=2026-12-07T09:00` | 完成 12-07 后取消该次 pending，预生成 12-14；规则不结束 |
| S08 | 间隔 + COUNT | `FREQ=DAILY;INTERVAL=2;COUNT=5;DTSTART=2026-12-07T09:00` | 窗口内最多 5 次；第 6 次不生成；跳过只影响本次 occurrence |
| S09 | 春季 DST 不存在时间 | `America/New_York`，`2027-03-14 02:30` | 顺延为 `03:30 EDT`；只生成 1 行，不双发 |
| S10 | 秋季 DST 重复时间 | `Europe/London`，`2026-10-25 01:30` | 取第一次 BST `01:30`；只生成 1 行，不双发 |

## 3. 进度表

| 大条目 | 小条目 | 状态 | 提交 | 审计 | 容量 |
| --- | --- | --- | --- | --- | --- |
| M2.1 提醒模型与规则引擎 | 3 / 3 | 已闭环 | `d3adfde` / `626be29` / `67050fd` | Pass（边界见验收 §8） | 4 → 3 |
| M2.2 tick、claim 与状态机 | 3 / 4 | 进行中 | `53c2c33` / `1b9cd66` / `6c7eefe` | Pass（边界见验收 §8） | 5 → 3 |
| M2.3 Web Push 与订阅健康 | 3 / 3 | 已闭环 | `3cb91a0` / `c066406` / `a723204` | Pass（边界见验收 §8） | 4 → 3 |
| M2.4 多通道降级与回执 | 3 / 3 | 已闭环 | `7ee4b0e` / `05156e1` / `6d699cb` | Pass（边界见验收 §8） | 4 → 3 |
| M2.5 提醒 UI 与测试入口 | 2 / 2 | 已闭环 | `27050f7` / `7ef3f82` | Pass（边界见验收 §8） | 3 → 2 |
| M2.6 Markdown 镜像与验收 | 1 / 2 | 进行中 | `6179c42` | Pass（边界见验收 §8） | 3 → 1 |

## 4. 主线与原子条目

### M2.1 提醒模型与规则引擎

- **目标**：把提醒规则变成可查询的物化投递行，覆盖相对到期、相对计划开始与绝对时间三类锚点。
- **优先级**：P0。
- **范围**：`reminders` / `reminder_fires` 实体与 migration；提醒 CRUD；未来 30 天物化；任务变更、occurrence 完成 / 跳过与删除时的重算与取消；接收者解析。
- **验收标准**：
  1. 三类锚点各有单测，`UNIQUE(reminder_id, occurrence_at, channel)` 能阻止重复 fire。
  2. 修改任务的到期、计划时间或重复规则后，旧的 pending fire 被删除并按新规则重建。
  3. 完成或跳过某次 occurrence 后，该次 pending fire 取消，下一次 fire 已预生成。
  4. 全天任务按 `due_tz` 当地 09:00 生成 fire，不按当地 00:00。
- **不做什么**：不做发送、通道实现与 UI（分别归 M2.2–M2.5）；不做按标签或智能清单的批量提醒。
- **依赖**：M1.4.1 RRULE 与 [任务需求 §4.1](../design/01-requirements.md#41-列表与任务)。
- **交付物**：实体、migration、`server/services/reminders/`、`shared/types/reminders.ts`、单测。
- **风险与缓解**：RRULE 展开与物化窗口重复计算导致漏发；把展开收敛到单一 occurrence 服务，并用唯一约束兜底。

#### M2.1.1 提醒数据模型与 migration（P0）

- 目标：新增 `reminders` / `reminder_fires` EntitySchema 与 migration，包含 anchor、offset、channels、状态机、attempts、claimed / sent / acked 与唯一约束。
- 验收：空库与 M1 库都能迁移且重复启动幂等；`occurrence_at` 非重复任务用空串；唯一约束与索引生效；`pnpm typecheck` / `pnpm build` 通过。
- 交付物：`server/database/entities/reminders.ts`、`server/database/migrations/create-reminder-schema.ts`、`shared/types/reminders.ts`、Zod 校验。
- 依赖：M1 任务与 occurrence 模型。

#### M2.1.2 规则计算与 30 天物化（P0）

- 目标：按 anchor 计算 `fire_at`，为未来 30 天生成 fire；重复任务按 occurrence 展开，每天向后延窗。
- 验收：三类锚点、全天 09:00、`America/New_York` / `Europe/London` / `Asia/Shanghai` 的 DST 用例通过；重复物化结果幂等；窗口外不生成。
- 交付物：`server/services/reminders/materialize.ts`、复用 `shared/recurrence`、单测。
- 依赖：M2.1.1 / M1.4.1。

#### M2.1.3 提醒 CRUD 与变更重算（P0）

- 目标：提醒增删改查 API；任务 / occurrence 变更触发重算或取消；接收者按 assignee → 列表 owner 解析。
- 验收：同一任务可有多条提醒；跨用户不可读写；assignee 是 agent 时回退列表 owner；删除提醒后对应 pending fire 取消。
- 交付物：`server/services/reminders/`、`server/api/tasks/[id]/reminders*`、`shared/validation/reminders.ts`、测试。
- 依赖：M2.1.2。

### M2.2 tick、claim 与状态机

- **目标**：单一 tick 完成窗口扩展、到期扫描、claim、投递编排与清理；双实例只发一次，重启不重发。
- **优先级**：P0。
- **范围**：`POST /api/internal/tick`、`CRON_SECRET`、条件更新 claim、退避与最大尝试、sending 超时回收、每日维护、V2 / V10 验证脚本。
- **验收标准**：
  1. 无 / 错误 `CRON_SECRET` 返回 401，正确时返回扩展 / 扫描 / claim / 投递 / 清理计数。
  2. 两个 worker 并发处理同一 fire 只产生 1 次投递，另一个 claim 影响 0 行。
  3. `sending` 超过 5 分钟被下一轮回收为 `failed` 并按退避重试。
  4. 服务重启后已 `sent` / `acked` 的 fire 不再发送。
  5. V2 连续 72 小时与 V10 并发脚本有可复查证据。
- **不做什么**：不在应用内启动常驻定时器；不引入 Redis / 分布式锁 / 消息队列。
- **依赖**：M2.1；宿主 cron 或独立 cron 容器（M0）。
- **交付物**：tick API、claim / 状态机服务、maintenance 服务、验证脚本与记录。
- **风险与缓解**：cron 未配置导致静默漏发；健康检查暴露 `lastTickAt`，超过 5 分钟即告警。

#### M2.2.1 tick 端点与鉴权（P0）

- 目标：`POST /api/internal/tick` 用 `CRON_SECRET` 鉴权，串联扩展、扫描、claim、投递与清理。
- 验收：错误 / 缺失 secret 返回 401 且无副作用；正确 secret 返回各阶段计数；单次扫描条数可配置，默认 20。
- 交付物：`server/api/internal/tick.post.ts`、env 校验、health 增加 `lastTickAt`、集成测试。
- 依赖：M2.1.2。

#### M2.2.2 claim、退避与卡死恢复（P0）

- 目标：条件更新抢单；记录 attempts；失败退避；`sending` 超时回收；终态不可再 claim。
- 验收：并发同一 fire 只有 1 个 claim 成功；超时回收后可重试；达到尝试上限转 `failed` 不再自动重试；`sent` / `acked` / `cancelled` 不可再抢。
- 交付物：`server/services/reminders/claim.ts`、状态机单测。
- 依赖：M2.2.1。

#### M2.2.3 每日维护与清理（P0）

- 目标：把物化窗口向后延 30 天；清理 90 天前的终态 fire；超过宽限窗口的 pending 标 `skipped`。
- 验收：维护后未来 fire 存在；清理只影响终态与超期 pending；宽限内 pending 不被误删；维护幂等且单次有时限。
- 交付物：`server/services/reminders/maintenance.ts`、单测。
- 依赖：M2.2.1。

#### M2.2.4 V2 / V10 验证（P0，退出门槛）

- 目标：产出 72 小时连续运行与双实例并发 claim 的证据，关闭 G-M2-1。
- 验收：双实例脚本断言同一批 fire 只投递一次；72 小时记录无漏发 / 重发，差值 ≤ 60 秒；失败项写清原因与影响。
- 交付物：`scripts/reminder-soak.mjs`、双实例脚本、部署说明、验收证据。
- 依赖：M2.2.2；需要 cron 环境与可长时间运行的主机。

### M2.3 Web Push 与订阅健康

- **目标**：Android 与桌面浏览器能订阅并接收 Web Push，点击回到任务；默认不暴露任务内容。
- **优先级**：P0。
- **范围**：VAPID 配置；订阅注册 / 更新 / 删除；Service Worker push / notificationclick；隐私 payload；tag 折叠；404 / 410 与失败计数清理。
- **验收标准**：
  1. 订阅后发送测试提醒能在浏览器显示，点击打开对应任务。
  2. 锁屏默认只显示脱敏计数文案（如「1 条任务到期」），不出现任务标题；聚合计数口径见 G-M2-6。
  3. 404 / 410 立即删除订阅；连续 5 次失败禁用；30 天未续订清理。
  4. 多设备独立订阅，登出只删除当前设备；权限被拒绝时有引导。
- **不做什么**：不承诺桌面浏览器退出 / 休眠时必达；不把 Declarative Web Push 作为主路径（M4）；不做原生推送。
- **依赖**：M2.1 / M2.2；HTTPS 或 localhost（M0）。
- **交付物**：`web-push` 依赖、订阅 API、Service Worker、订阅 composable、单测与 e2e。
- **风险与缓解**：iOS 18.4 以下无 Web Push；入口按能力检测显示，外部通道兜底，iOS 真机验证留在 M4。

#### M2.3.1 VAPID 与订阅 API（P0）

- 目标：加载 VAPID 配置，新增 `push_subscriptions` 表与订阅注册 / 更新 / 删除 API。
- 验收：缺少 VAPID 配置时接口显式 503 并提示；同一 `endpoint_hash` 幂等更新 `last_seen_at`；登出删除当前设备；跨用户不可见。
- 交付物：`web-push` 依赖、entity / migration、`server/services/push/subscriptions.ts`、`server/api/push/subscriptions*`、composable。
- 依赖：M2.1.1 / M0 环境配置。

#### M2.3.2 Service Worker 推送与通知点击（P0）

- 目标：`push` 事件展示通知；payload 默认脱敏；同任务 `tag` 折叠；点击打开任务并上报 ack。
- 验收：锁屏默认无标题；点击定位到对应任务；同一任务多提醒折叠；无权限时有可读提示。
- 交付物：Service Worker push handler、payload builder、深链、e2e。
- 依赖：M2.3.1。

#### M2.3.3 订阅健康（P0）

- 目标：按投递结果维护订阅：404 / 410 删除、失败计数与禁用、30 天未续订清理。
- 验收：三类清理各有单测；单设备失败不影响其他设备；清理后不再尝试投递。
- 交付物：发送结果处理、清理任务、测试。
- 依赖：M2.3.1 / M2.2.3。

### M2.4 多通道降级与回执

- **目标**：主通道失败或未确认时，按配置升级到飞书 / Server 酱 / 邮件 / ntfy；只有用户确认才算已读。
- **优先级**：P0。
- **范围**：`notification_channels` 加密存储；push-all-in-one 适配；`escalate_after_seconds`；ack。
- **验收标准**：
  1. 主通道失败后按 `channels` 顺序升级，`ack` 或任务完成会取消后续通道。
  2. 频道配置以 AES-256-GCM 密文存储，数据库不出现明文密钥。
  3. 通知点击或 App 内确认写入 `acked_at`，重复 ack 幂等。
- **不做什么**：不把「推送到达」当「已读」；不用 Apprise；不做短信 / 电话。
- **依赖**：M2.2 / M2.3；`ENCRYPTION_KEY`。
- **交付物**：channels 服务与 API、push-all-in-one 适配、ack API、升级测试。
- **风险与缓解**：第三方通道不稳定产生噪声；记录 `last_error`，4xx 不重试，失败在投递记录可见。

#### M2.4.1 通道配置加密与 CRUD（P0）

- 目标：新增 `notification_channels` 表；AES-256-GCM 加密存储；飞书 / Server 酱 / 邮件 / ntfy 四类配置。
- 验收：缺 `ENCRYPTION_KEY` 拒绝保存；库中无明文；删除通道后不再投递；错误配置有明确提示。
- 交付物：entity / migration、`server/services/channels/`、`server/api/notification-channels*`、加密工具与测试。
- 依赖：M2.1.1 / M0 环境配置。

#### M2.4.2 push-all-in-one 投递适配（P0）

- 目标：四个通道的发送适配与结果映射；每个通道独立 fire。
- 验收：每通道至少一条 mock 单测；Webhook 4xx 不重试，邮件类可重试；结果写 `last_error` / `sent_at`。
- 交付物：`push-all-in-one` 依赖、`server/services/push/channels.ts`、测试。
- 依赖：M2.4.1 / M2.2.2。

#### M2.4.3 升级与回执（P0）

- 目标：按 `escalate_after_seconds` 升级；ack / 任务完成取消后续；重复 ack 幂等。
- 验收：升级时序单测通过；ack 后后续 `cancelled`；任务完成后后续取消；重复 ack 只更新一次。
- 交付物：`server/services/reminders/escalation.ts`、`server/api/reminders/fires/[id]/ack.post.ts`、测试。
- 依赖：M2.4.2。

### M2.5 提醒 UI 与测试入口

- **目标**：用户能在任务详情配置提醒，在设置里测试并查看投递记录。
- **优先级**：P0。
- **范围**：详情提醒卡片（预设 / 自定义 / 通道顺序）；设置页通知区（开关、显示标题、测试提醒、投递记录）；投递记录列表。
- **验收标准**：
  1. 详情可新增 / 修改 / 删除三类提醒，保存后 tick 能查到对应 pending fire。
  2. 设置页「发送测试提醒」对当前用户生效并写入一条投递记录。
  3. 投递记录展示 state / attempts / last_error / 时间，可分页。
  4. 320 / 390 / 1440 无横向溢出，键盘可达，亮暗主题正常。
- **不做什么**：不做通知历史中心；不做任务级 per-channel 覆盖（M5 共享再评估）。
- **依赖**：M2.1 / M2.3 / M2.4。
- **交付物**：提醒组件、设置页区块、API、e2e 与视觉基线。
- **风险与缓解**：移动端设置项过多；用折叠分组与默认值收敛，关键操作保持 44×44。

#### M2.5.1 任务详情提醒卡片（P0）

- 目标：任务详情新增提醒卡片，支持今天 / 明天 / 自定义预设与通道顺序。
- 验收：三类提醒可保存；保存后 tick 查询到 pending fire；移动端主操作 ≥44×44；键盘可达。
- 交付物：`components/task/ReminderCard.vue`、任务详情集成、e2e。
- 依赖：M2.1.3 / M2.4.1。

#### M2.5.2 设置页通知与投递记录（P0）

- 目标：设置页通知区提供开关、显示标题、通道配置、发送测试提醒与最近投递记录。
- 验收：测试提醒发送并落记录；记录字段完整；「通知显示任务标题」默认关闭；无通道时有引导。
- 交付物：设置页通知区、`/api/reminders/test`、`/api/reminders/fires`、e2e。
- 依赖：M2.3.1 / M2.4.1。

### M2.6 Markdown 镜像与验收

- **目标**：每日生成稳定的 `tasks.md`，完成 M2 验收、退出条件检查与文档同步。
- **优先级**：P0。
- **范围**：Markdown 导出；每日生成挂到 tick / 维护；M2-A1–A6 验收；10 条提醒规则抽查；移动模拟与 V2 / V10 证据；E1 退出条件检查。
- **验收标准**：
  1. 同日重复生成内容字节一致，任务 / 列表计数与数据库一致。
  2. 特殊字符、换行、空列表不破坏 Markdown；写失败不覆盖上一份文件。
  3. M2-A1–A6 逐项有证据，10 条提醒规则抽查表完整。
  4. E1 与 Vikunja + CalDAV 的提醒可靠性、迁移成本、日常手感有结论。
  5. `pnpm check` 全绿，验收文档与 roadmap / todo 状态同步。
- **不做什么**：不生成 HTML / PDF 镜像；不做 git 自动提交或推送。
- **依赖**：M2.1–M2.5；桌面 Chrome 移动模拟、cron 与 72 小时环境。
- **交付物**：Markdown exporter、生成入口、`docs/audits/2026-12-*-m2-acceptance.md`、归档更新。
- **风险与缓解**：模拟环境无法证明锁屏样式与到达率；M2-A1 / M2-A5 按「模拟通过 + 真机遗留」记录，不伪装为真机通过。

#### M2.6.1 每日 Markdown 镜像（P0）

- 目标：生成 `tasks.md`，稳定排序、原子写入、路径与开关可配置。
- 验收：同日两次生成字节一致；计数一致；特殊字符安全；失败保留旧文件；每日只生成一次。
- 交付物：`server/services/export/markdown.ts`、tick 调用、单测。
- 依赖：M2.2.1。

#### M2.6.2 M2 验收与文档同步（P0）

- 目标：M2-A1–A6、10 条规则抽查、移动模拟与 V2 / V10 证据、E1 结论与归档。
- 验收：验收表逐项结论；未通过项显式登记；`pnpm check` 全绿；roadmap / todo / 架构文档一致。
- 交付物：验收记录、归档、文档更新、提交记录。
- 依赖：M2.1–M2.6.1。

## 5. 验收对照

| 编号 | 判据 | 计划证据 |
| --- | --- | --- |
| M2-A1 | Android 锁屏准时收到通知；点击打开对应任务 | 桌面 Chrome 移动模拟端到端（G-M2-2）；锁屏与到达率列为真机遗留 |
| M2-A2 | 服务重启后不重发已发送的提醒 | M2.2.2 状态机单测 + 重启演练 |
| M2-A3 | 两个 worker 并发只产生一次投递 | M2.2.4 双实例脚本 + 数据库断言 |
| M2-A4 | 主通道失败后按配置升级到第二通道 | M2.4.3 升级时序单测 + 投递记录 |
| M2-A5 | 锁屏通知默认不含任务标题 | M2.3.2 payload 单测 + 移动模拟通知截图；真机锁屏截图遗留 |
| M2-A6 | 404 / 410 与 30 天未续订订阅被清理 | M2.3.3 清理单测 + 投递日志 |

需求覆盖：FR-REM-01 → M2.1.2 / M2.1.3；FR-REM-02 → M2.1.2；FR-REM-03 → M2.2.2；FR-REM-04 → M2.3.1 / M2.3.2；FR-REM-05 → M2.4.2 / M2.4.3；FR-REM-06 → M2.4.3；FR-REM-07 → M2.3.2；FR-REM-08 → M2.3.3；FR-REM-09 → M2.1.3；FR-REM-10 → M2.5.2。

## 6. 执行顺序与收口条件

建议顺序：M2.1 → M2.2 → M2.3 / M2.4（可并行）→ M2.5 → M2.6。M2.2.4 在 M2.2 收口后启动，G-M2-2 在 M2.3 / M2.5 完成后执行。

收口条件：

1. 17 个原子条目全部「已闭环」，或未闭环项有明确载体与阻塞原因。
2. M2-A1–A6 逐项有结论；模拟可验证项通过，真机锁屏 / 到达率显式遗留；G-M2-1 / G-M2-2 关闭；G-M2-3 的 10 条抽查表完整。
3. E1 退出条件检查有「继续 / 转向 Vikunja」结论。
4. `pnpm check` 全绿；文档同步；M2 正文迁入 `todo-archive.md`。

## 7. 相关文档

- [阶段路线图索引](./roadmap.md)
- [待办归档](./todo-archive.md)
- [Backlog](./backlog.md)
- [规划规范](../standards/planning.md)
- [M2 路线图](../design/04-roadmap.md#5-m2-提醒)
- [提醒架构](../design/02-architecture.md#7-提醒引擎)
- [提醒需求 FR-REM](../design/01-requirements.md#42-提醒与推送)
