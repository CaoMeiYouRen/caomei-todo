# caomei-todo 决策记录

> 版本：v3.7 │ 日期：2027-01-02 │ 关联：[立项文件](00-charter.md) · [技术架构](02-architecture.md) · [迁移调研](05-migration-microsoft-todo.md) · [caomei-ui 评估](06-caomei-ui-reevaluation.md) · [To Do 对标](07-microsoft-todo-parity.md) · [UI 设计审计](08-ui-design-audit.md) · [E1 复评结论](14-e1-review.md)
> 规则：任何偏离架构文档的实现，先在这里补一条 ADR，再改代码。ADR 不删除；被推翻时标记"已废弃"并指向新条目。

## 1. 决策索引

| 编号 | 决策 | 状态 |
| --- | --- | --- |
| ADR-001 | 服务端权威 + LWW，不上 CRDT | 已采纳 |
| ADR-002 | 一期仅 SQLite；Postgres / MySQL 二期可选 | 已采纳（用户裁定） |
| ADR-003 | 本地账号先行，二期接 caomei-auth OIDC | 已采纳（用户裁定） |
| ADR-004 | PWA 优先，不做原生；壳层延后评估 | 已采纳 |
| ADR-005 | 提醒由外部 cron 触发，不用 Nitro scheduledTasks 作主路径 | 已采纳 |
| ADR-006 | 物化 fire 表 + 条件更新 claim | 已采纳 |
| ADR-007 | 多通道用 push-all-in-one，不用 Apprise | 已采纳 |
| ADR-008 | due 与 scheduled 分离，提醒独立成表 | 已采纳 |
| ADR-009 | 重复任务按 occurrence 完成 | 已采纳 |
| ADR-010 | 步骤用独立表，不做嵌套子任务 | 已采纳 |
| ADR-011 | AI assignee：快照 + 人工验收 + 成本记账 | 已采纳 |
| ADR-012 | MCP server 是薄客户端，不直连数据库 | 已采纳 |
| ADR-013 | 时间存 UTC ISO 文本 + IANA 时区字段 | 已采纳 |
| ADR-014 | 只用一个组件库 caomei-ui；移动缺口上游优先（1.6.0 已提供移动组件） | 已采纳（用户裁定） |
| ADR-015 | 互操作分级：ICS 先行，CalDAV 设门槛 | 已采纳 |
| ADR-016 | 许可 MIT | 已采纳（用户裁定） |
| ADR-017 | UUIDv7 + 间隙排序 | 已采纳 |
| ADR-018 | 导出是一等公民 | 已采纳 |
| ADR-019 | 桌面推送按"尽力送达"设计 | 已采纳 |
| ADR-020 | 不做系统级全局热键 | 已采纳 |
| ADR-021 | Microsoft Graph 只读迁移工具，不做双向同步 | 已采纳 |
| ADR-022 | To Do 核心体验对齐：P0 功能 + 语义样式，不做像素复刻 | 已采纳 |
| ADR-023 | Web Push 使用独立 `/push/` scope 的 Service Worker | 已采纳 |
| ADR-024 | 提醒删除用 `enabled=0` 软停用，保留投递历史 | 已采纳 |
| ADR-025 | 测试提醒使用独立 `reminder_test_logs` | 已采纳 |
| ADR-026 | 任务指派记录独立成表，attempt 历史保留快照 | 已采纳 |
| ADR-027 | MCP 写操作幂等以 `mcp_requests` 唯一键去重 | 已采纳 |
| ADR-028 | 预算语义与参考单价表 | 已采纳（用户裁定） |
| ADR-029 | 列表成员多态 + 软删除；邀请码只存哈希 | 已采纳 |
| ADR-030 | 共享写权限：editor 管任务，owner 管列表与成员 | 已采纳 |
| ADR-031 | 移动列表只清除人类指派，agent 指派随任务保留 | 已采纳 |
| ADR-032 | 共享变更通知 5 分钟聚合、默认开启、正文脱敏 | 已采纳 |
| ADR-033 | 附件本地存储 + 软删除；Docker 目录固定在 /data | 已采纳 |
| ADR-034 | 回收站物理清理默认 30 天，可配置 | 已采纳 |
| ADR-035 | i18n 用官方模块，no_prefix + cookie 持久化 | 已采纳 |
| ADR-036 | 列表背景：预设随包、自定义入卷、单列表一张 | 已采纳 |
| ADR-037 | 个人中心：头像入附件卷，邮箱能力依赖邮件服务 | 已采纳 |
| ADR-038 | E1 复评结论：继续自研（排除转向 Vikunja + CalDAV） | 已采纳（用户裁定） |
| ADR-039 | 维护者 CLI 用户清理两阶段：软删除 → 显式备份 / 确认的匿名化或物理清理 | 已采纳（用户 2026-12-29 授权） |

## 2. ADR 详情

### ADR-001 服务端权威 + LWW

- **背景**：单人 / 2–5 人场景，离线写入需要合并；CRDT 会带来不可查询的数据结构、服务端运行时与迁移成本。
- **决策**：服务端是唯一事实源；客户端记录操作日志，服务端按 `version` 做整条记录 LWW；删除优先。
- **后果**：实现简单、可查询、易迁移；极端并发下可能丢一次字段级修改。真需要多人实时编辑同一任务时再评估 CRDT。
- **复核点**：出现"两人同时改同一任务导致内容丢失"的真实投诉。

### ADR-002 一期仅 SQLite，二期再做 Postgres / MySQL

- **背景**：原架构文档写 Postgres，原立项文件写 SQLite；个人自托管更看重单文件备份与零运维。数据库扩展会带来 CI 矩阵、迁移脚本与方言差异。
- **决策**：一期只实现 SQLite（better-sqlite3，WAL），不提供切库开关；二期再接 Postgres 与 MySQL，二者同为可选。一期实体与查询保持可移植，遵循架构文档的可移植性清单。
- **后果**：一期零数据库运维，但只支持单实例；Docker 必须解决 better-sqlite3 原生依赖；MySQL 对 TEXT 主键、部分索引、CHECK 版本的限制需在二期前处理。
- **复核点**：需要两个以上 web 实例，或共享场景出现持续锁等待。

### ADR-003 本地账号先行，二期 OIDC

- **背景**：caomei-auth 已验证支持第三方应用注册与授权码流程，但首版接入会增加依赖与联调成本。
- **决策**：首版做本地账号（邮箱 + 密码、可关闭注册），认证用 **better-auth**：`user` / `session` / `account` / `verification` 由库管理，客户端用 `better-auth/vue`；二期接入 caomei-auth 时通过 `account` 表按 `(provider, subject)` 绑定现有 `user.id`。
- **后果**：首版可独立部署；认证端点、限流与 cookie 由 better-auth 维护；二期需要处理账号绑定、解绑、双登录并存。`user.id` 必须稳定，不能因登录方式变化而重建用户。
- **复核点**：第二个协作者加入，或需要多设备免密登录时。

### ADR-004 PWA 优先，不做原生

- **背景**：Windows / Android / Web 三端用一套 Nuxt 代码即可覆盖；iOS 的推送限制无法通过"再做一个 App"低成本解决。
- **决策**：PWA 为唯一客户端；壳层（Tauri / Capacitor）只在托盘常驻、开机自启、后台推送成为硬需求时评估。
- **后果**：零壳层成本；iOS 体验受系统限制。壳层评估必须单独 ADR，不在本期承诺。
- **复核点**：M4 结束仍觉得"必须装一个桌面程序"。

### ADR-005 外部 cron 触发提醒

- **背景**：Nitro 的 `tasks` / `scheduledTasks` 仍标注 experimental；多实例与重启行为需要额外验证。
- **决策**：应用暴露 `POST /api/internal/tick`（`CRON_SECRET` 鉴权）；由宿主 cron 或独立容器每分钟调用；应用内不启动常驻定时器。
- **后果**：调度行为可观测、可替换；需要部署方配置 cron。即使误配多个 cron，claim 仍保证不重复发送。
- **复核点**：Nitro 定时任务转正且经过多实例验证。

### ADR-006 物化 fire 表 + 条件更新 claim

- **背景**：提醒需要防重试重发与多实例并发；分布式锁过重。
- **决策**：为每个（提醒、occurrence、通道）物化一行 fire；发送前用 `UPDATE ... WHERE id=? AND state='pending'` 抢单，受影响行数为 1 才发送。
- **后果**：一条 SQL 同时解决幂等与并发；需要维护物化窗口与过期清理。
- **复核点**：fire 表行数增长过快，或出现状态卡死。

### ADR-007 多通道用 push-all-in-one

- **背景**：Apprise 覆盖广，但项目已有自研 MIT 库，功能覆盖飞书 / Server 酱 / 邮件 / ntfy 等；少一个 Python 运行时依赖。
- **决策**：Web Push 自己实现（浏览器订阅管理无法外包）；其他通道走 `push-all-in-one`。
- **后果**：通道能力受自有库限制；新增通道需上游支持或自行扩展。所有推送仍在服务端执行。
- **复核点**：出现 push-all-in-one 不支持但必须使用的通道。

### ADR-008 due 与 scheduled 分离

- **背景**：迁移期最高频错误是把"提醒我"塞进截止时间，导致逾期算法全错。
- **决策**：`due_at` 是硬约束；`scheduled_start/end` 是软约束；提醒是独立表，按 anchor + offset 计算。
- **后果**：查询与 UI 需要区分两者；日历只渲染 scheduled，到期列表按 due。
- **复核点**：无。

### ADR-009 重复任务按 occurrence 完成

- **背景**：To Do 支持"完成这一次"，很多替代品只支持结束整条规则，迁移用户最常抱怨。
- **决策**：`task_occurrences` 记录每次完成 / 跳过；任务保留 `next_occurrence_at`；完成本次不结束规则。
- **后果**：查询"今天到期"需要同时看任务与 occurrence；物化与推进逻辑需要单测。
- **复核点**：无。

### ADR-010 步骤用独立表

- **背景**：原草案用 `parent_id` 同时表达子任务与步骤，会把到期、提醒、排序语义搅在一起。
- **决策**：`task_steps` 独立表，一层 checklist；不做嵌套子任务。
- **后果**：步骤不参与提醒与逾期；未来若要做子任务，需新增模型而不是复用步骤。
- **复核点**：出现"步骤也需要到期 / 负责人"的真实需求。

### ADR-011 AI assignee 的边界

- **背景**：Copilot / Linear 的先例表明：上下文快照、人工验收、成本可见是三个关键点。
- **决策**：指派时写快照；agent 完成进入 `awaiting_human`；人类确认才 `done`；`ai_runs` 记 tokens / cost / model；预算超限转人工。
- **后果**：多两个状态与一套成本表；换来可追责与可控成本。Agent 不接收推送，提醒发给人类责任人。
- **复核点**：AI 任务占比高到需要自动验收时，再讨论可信度分级。

### ADR-012 MCP 是薄客户端

- **背景**：MCP 若直连数据库，会绕过 API 校验、权限与审计，且 stdio / HTTP 两套实现容易漂移。
- **决策**：`packages/mcp-server` 只调用 REST API；stdio 与 HTTP 共用同一套工具实现；所有写操作带 `client_request_id` 幂等。
- **后果**：多一跳网络开销；换来权限、审计、校验单点。离线场景不适用于 MCP。
- **复核点**：MCP 调用量导致 API 成为瓶颈（目前不太可能）。

### ADR-013 时间存 UTC ISO 文本

- **背景**：不同数据库的时间类型、时区转换行为不同；提醒与导出需要稳定比较。
- **决策**：所有时间字段存 UTC ISO-8601 文本；业务时区另存 IANA 字段；展示层按用户时区转换。
- **后果**：跨库一致、可直接比较与索引；失去数据库原生时间函数的部分便利。禁止在 SQL 里做时区转换。
- **复核点**：出现复杂的时间聚合查询，文本比较不够用。

### ADR-014 单组件库 + 移动上游优先

- **背景**：caomei-ui 1.x 是响应式基线，不是移动优先；用户明确要求移动端刚需组件应反馈上游，而不是先自建。2026-12-06 复核时，caomei-ui 已发布 1.6.0，移动组件、手势、列表与虚拟列表、安全区 / 触摸密度 / 主题能力均已具备。
- **决策**：只用 caomei-ui `^1.6.0`，不引入 PrimeVue / Vant；移动壳在应用层组装；按"三条标准"判定是否提上游。原"库内没有移动专属组件"的事实前提作废，但"单库 + 上游优先 + 不复制私有组件库"的决策不变。
- **后果**：移动体验不再受"缺组件"阻塞；剩余组合缺口（日历事件视图、分组虚拟列表 + 拖拽）应用层先用现有原语组合。上游排期仍会影响体验改进；禁止在应用层复制一套"私有组件库"。
- **复核点**：同一缺口在 3 个页面重复实现，且上游 1 个月无响应。2026-12-06 复核：ActionSheet / Cell / List / Tabbar / Picker / SwipeAction / PullRefresh / InfiniteScroll / DragSort / SearchBar / NavBar / VirtualList / PinchZoom / Collapsible / Combobox 均已提供，详见 [06](06-caomei-ui-reevaluation.md)。

### ADR-015 互操作分级

- **背景**：CalDAV 的 VTODO 语义、提醒、重复在客户端支持不一；一次性做全风险高。
- **决策**：M1 只做 ICS 导出；M4 做日历视图、CalDAV 与派生 VEVENT；L3 不做；每档有独立门槛。
- **后果**：短期内第三方客户端只能读导出文件；换来主线不被协议细节拖死。
- **复核点**：Thunderbird 与 Apple 提醒实测结果。

### ADR-016 许可 MIT

- **背景**：与 caomei-ui、caomei-auth 等项目一致；参考实现多为 AGPL。
- **决策**：MIT。AGPL 项目只读设计与数据模型，不复制代码；如需借鉴具体实现，先确认许可边界。
- **后果**：可自由使用与分发；不附带专利授权条款（如有需要再评估）。
- **复核点**：商业化或引入 AGPL 代码时。

### ADR-017 UUIDv7 + 间隙排序

- **背景**：离线创建需要客户端生成 ID；自增 ID 会冲突。拖拽排序若用连续整数会导致大面积重排。
- **决策**：主键用 UUIDv7（可按时间排序）；`sort_order` 用整数间隙（步长 1024），间隙耗尽时后台重排。
- **后果**：离线创建简单、排序写入少；需要重排任务与并发排序冲突处理。
- **复核点**：单列表超过 10 万条（不太可能）。

### ADR-018 导出是一等公民

- **背景**：项目存在理由是数据主权；"能导出"不能是最后补的功能。
- **决策**：M1 就提供 JSON 导出；M1 提供 ICS 导出；M2 提供 Markdown 镜像；备份与恢复演练进入验收。
- **后果**：每个新实体都要考虑导出映射；换来可迁移与可审计。
- **复核点**：新增实体时未更新导出器。

### ADR-019 桌面推送按"尽力送达"设计

- **背景**：Web Push 依赖浏览器进程与系统通知服务。Windows 上浏览器完全退出或系统休眠时，通知可能延迟到下次启动 / 唤醒，不能承诺"必达"。
- **决策**：手机端作为准点验收对象；桌面端在浏览器运行时可收，其他情况允许延迟；邮件 / 飞书通道作为兜底；产品文案明确写出边界。
- **后果**：不把"电脑休眠仍准时"写进验收；需要维护降级通道。若未来必须必达，再评估常驻壳层。
- **复核点**：出现桌面漏发投诉，且兜底通道未被使用。

### ADR-020 不做系统级全局热键

- **背景**：纯 PWA 没有注册系统级热键的 API。原目标"Windows 全局快捷键 ≤ 3 秒"无法直接实现。
- **决策**：提供应用内快捷键、manifest 快捷方式、可被系统快捷方式调起的快速添加 URL；由用户自行绑定系统级快捷键（如 PowerToys）。真正的全局热键留给壳层评估。
- **后果**：首次落库速度依赖用户是否愿意绑定；不安装任何东西也能用。
- **复核点**：M4 壳层评估时重新讨论。

### ADR-021 Microsoft Graph 只读迁移工具

- **背景**：官方 To Do 导出工具尚未发布，格式与限制未知；Graph v1.0 支持个人账号 delegated `Tasks.Read`，可读清单 / 任务 / 步骤 / 分类 / 重复 / 提醒 / 附件，但 My Day、列表分组、手动排序、共享成员不可得；API 退役晚于 App，日期未定。
- **决策**：M1 提供一次性、只读、本机运行的迁移 CLI；输出原始 JSON + 规范化导入包 + 警告；官方导出工具发布后按其支持范围补差异。不做运行时同步、不做双向同步、不做应用内 OAuth 导入。
- **后果**：增加 3–5 天；可提前验证字段映射，不再被官方导出阻塞；部分数据需手工重建；工具随 API 退役而停止维护。
- **复核点**：官方导出工具发布；Graph API 退役公告；出现双向同步的真实需求。

### ADR-022 To Do 核心体验对齐

- **背景**：项目的两条存在理由之一是"复刻 To Do 的具体交互"。只写功能名不够，列表头、任务行、详情面板、主题与移动布局都会决定"像不像"。同时，像素级复刻会带来长期维护成本，并与 caomei-ui 的 token 体系冲突。
- **决策**：以 [07](07-microsoft-todo-parity.md) 的 P0 清单作为 M1 对齐基线；功能语义、信息层级、交互路径对齐 To Do；视觉用 caomei-ui 1.6.0 token 实现，只做语义与密度对齐，不做像素复刻。To Do 的 Microsoft 365 集成（标记邮件、Planner、Cortana、MSA 多账号）明确不复刻。
- **后果**：M1 增加约 2 天用于列表主题、排序模式、快捷键与视觉基线；换来可验收的"像 To Do"而不是主观感受。后续新增功能先问"是否在 P0/P1 清单内"，避免范围膨胀。设计阶段已按 [08](08-ui-design-audit.md) 修正方向性问题。
- **复核点**：M1 结束时 320 / 390 / 768 / 1024 / 1440 能完成 To Do 核心闭环，200% 缩放可用；若视觉基线维护成本高于收益，降级为"功能对齐 + 默认主题"，不再维护列表背景图。

### ADR-023 Web Push 使用独立 scope 的 Service Worker

- **背景**：主 PWA 使用 Workbox `generateSW`，直接注入 push 监听需要改用 `injectManifest` 或依赖不稳定的 `importScripts`，会冒离线缓存回归风险。
- **决策**：保留主 Workbox SW；新增 `/push-worker.js`，scope `/push/`，只处理 `push` 与 `notificationclick`；订阅绑定该独立 registration。
- **后果**：两个 Service Worker 并存；通知点击在 `/push/` scope 内无法直接 `clients.matchAll` 应用窗口，统一 `clients.openWindow(url)`。若重复窗口成为问题，再迁移主 SW 到 `injectManifest`。`navigator.serviceWorker.getRegistration('/push/')` 会按最长前缀匹配返回根 scope 的主 worker，必须校验 `registration.scope` 路径为 `/push/`，否则订阅会误绑到没有 `push` 监听的 Workbox worker。
- **复核点**：出现通知点击开新窗口的明确投诉，或 Workbox 主线支持稳定注入 push。

### ADR-024 提醒删除用 `enabled=0` 软停用

- **背景**：项目规则要求删除可恢复；`reminder_fires` 需要保留投递历史，直接删 `reminders` 会级联丢历史。
- **决策**：删除提醒仅置 `enabled=0`，列表查询过滤停用项；重算时取消对应 pending fire，已发送 / 已确认历史保留。
- **后果**：数据库保留停用提醒；暂不提供恢复 UI；后续物理清理走独立任务。
- **复核点**：需要提醒恢复 / 历史查询，或停用行数量影响查询。

### ADR-025 测试提醒使用独立 `reminder_test_logs`

- **背景**：测试提醒没有真实任务与 occurrence，直接写 `reminder_fires` 需要伪造 `task_id` 或放宽非空约束。
- **决策**：新增 `reminder_test_logs` 记录测试发送；设置页投递记录合并任务 fire 与测试日志展示。
- **后果**：多一张小表与一次 UNION 展示；不污染任务数据与 fire 唯一约束。
- **复核点**：测试日志需要与任务投递共用筛选 / 统计时再合并模型。

### ADR-026 任务指派记录独立成表

- **背景**：重新指派需要生成新 attempt 并保留旧快照；若把快照与 attempt 直接放在 `tasks` 表，只能保留最新一次，驳回与失败历史不可追。
- **决策**：新增 `task_assignments` 表，每次指派 / 重派写一条记录，保存 `attempt`、快照、状态、驳回原因与失败信息；`tasks.assignee_type / assignee_id` 只表示当前负责人，`UNIQUE(task_id, attempt)` 防止重复 attempt。
- **后果**：多一张表与一次插入；换来完整指派历史，验收、成本与审计可按 attempt 对齐。快照只追加不更新，agent 无法回写。
- **复核点**：需要跨任务合并执行历史或按 agent 批量查看时，再评估物化视图或汇总表。

### ADR-027 MCP 写操作幂等以 `mcp_requests` 唯一键去重

- **背景**：MCP 客户端在网络抖动后可能重试同一写操作；仅靠业务表无法区分“重复调用”和“新的相同任务”，容易创建重复数据。
- **决策**：新增 `mcp_requests`，以 `(agent_id, tool, client_request_id)` 唯一约束记录请求哈希、状态与响应；同一 key 命中成功记录直接返回原响应，哈希不一致返回 409，处理中或失败不自动重试。
- **后果**：多一张小表与一次写；换来写操作可安全重试。幂等范围按 agent + 工具隔离，避免不同工具复用 key 冲突。
- **复核点**：需要跨工具共享幂等 key 或保留超过一个月的请求记录时，再调整唯一键与清理策略。

### ADR-028 预算语义与参考单价表

- **背景**：`monthly_budget_usd` 为 `null` 与 `0` 时语义不明确；模型价格变化快，写死单一价格会很快失真。
- **决策**：`null` = 不限额，`0` = 禁止新指派，正数 = 每月 USD 上限；内置版本化参考单价表（USD / 1M tokens），`AI_PRICING_JSON` 按模型名覆盖，未知模型明确报错。预算在指派与运行开始前检查；运行开始被拦截时任务转 `awaiting_human` 并写原因。
- **后果**：默认表只作参考，生产应按实际账单覆盖；未知模型必须配置，不能静默按 0 计费。月度汇总按 `started_at` 的 UTC 自然月统计。
- **复核点**：接入多 provider 或需要按模型路由时，再扩展单价表结构与计费规则。

### ADR-029 列表成员多态 + 软删除；邀请码只存哈希

- **背景**：M5 需要列表级三档权限与邀请码。架构 §5.2 已预留多态 `list_members`，但没有定义成员移除、邀请语义与凭据存储方式。
- **决策**：`list_members` 沿用 `(list_id, principal_type, principal_id)` 复合主键，补 `updated_at` / `deleted_at`；owner 以 `lists.owner_id` 为权威，迁移回填 owner 成员行，新建列表同时写成员行。邀请只能授予 editor / viewer，一次性、可撤销、可过期；数据库只存邀请码 SHA-256，明文仅在创建时返回一次。
- **后果**：成员移除保留记录、重新加入复用原行，便于审计；邀请码以 72 位随机熵 + 哈希存储，泄露风险可控。owner 转让与 agent 作为列表成员尚未实现。
- **复核点**：需要成员变更历史、owner 转让，或 agent 直接加入列表成员时再扩展。

### ADR-030 共享写权限：editor 管任务，owner 管列表与成员

- **背景**：列表级三档权限需要明确每个角色的可写范围；若 editor 能改列表元数据或删除列表，owner 对共享边界失去控制。
- **决策**：viewer 只读；editor 可创建 / 修改 / 移动 / 删除任务、步骤与提醒，并可批量操作；owner 独占列表元数据、分组、删除 / 恢复与成员管理。非成员一律 404，角色不足 403。共享列表沿用 owner 的分组名会泄露他人分组，非 owner 一律按未分组展示。
- **后果**：权限矩阵集中到 `assertListRole` 与 `list_members` 判断，各 service 不再自己写 owner 过滤；editor 无法重命名列表是可预期的限制。同步侧 `change_log` 增加 `list_id` 供共享可见性过滤；成员变更写一条 list 变更，让新成员能拉到列表。导出语义：可导入的 JSON 包只含本人列表，只读副本（ICS）可含可见列表；回收站物理清理仍由 owner 执行，成员可查看共享任务但清空只作用于本人列表；JSON 整包 `replace` 导入只删除本人列表，已共享给他人的列表会失去成员访问。邀请码保留 30 天，锚点为 `COALESCE(used_at, revoked_at, expires_at, created_at)`；清理挂在提醒 tick 上每分钟执行一次，失败只记录告警、不阻塞提醒投递，单实例语义。终态邀请清理采用 hard delete（无业务外键引用，属“软删除”原则的显式豁免）；未使用且无过期时间的邀请不清理。
- **复核点**：出现“editor 需要管理列表”的真实需求，或加入 owner 转让时重新评估。

### ADR-031 移动列表只清除人类指派

- **背景**：共享下“移动任务清除指派”只针对人类成员；AI 指派有独立状态机（`blocked_on_agent` + active assignment），清空 assignee 会让任务从 agent 队列消失。
- **决策**：移动 / 批量移动只在 `assignee_type = 'user'` 时清空指派；agent 指派与状态保持不变。人类指派改不到 `blocked_on_agent` 任务，需先完成或取消 AI 指派。
- **后果**：移动提示只承诺清除人类指派；人类与 AI 指派不会互相覆盖。
- **复核点**：需要“移动即取消 AI 指派”时，必须在同一事务里回落状态并关闭 assignment。

### ADR-032 共享变更通知

- **背景**：共享列表需要让相关成员知道他人创建 / 完成 / 删除任务，但逐条即时推送会造成通知风暴，且任务正文不应进入通知。
- **决策**：事件落 `share_notification_events`，tick 每 5 分钟按“成员 + 列表”聚合为一条“有 N 条更新”；正文只含列表名与条数，不含任务标题。默认开启，按用户偏好关闭；发送失败重试 3 次后放弃并记录告警。通道复用 Web Push，外部通道后续接入。
- **后果**：通知最多延迟 5 分钟；事件与偏好存数据库，发送前用 `sent_at` 条件更新 claim，多实例依赖统一 tick 调度。终态事件保留 30 天后清理。
- **复核点**：出现“必须实时通知”或接入外部通道时重新评估。

### ADR-033 附件本地存储与软删除

- **背景**：M5.3 需要任务附件；一期不接对象存储，必须保证自托管重启与备份不丢文件，同时避免未授权下载与路径穿越。
- **决策**：文件存 `ATTACHMENTS_DIR`（Docker 固定 `/data/attachments`），数据库只存服务端生成的 `storage_key`；单文件 20MB、MIME 白名单、下载强制 attachment + nosniff；删除为软删除，保留期由 `ATTACHMENT_RETENTION_DAYS` 配置（默认 30 天），提醒 tick 每轮最多清理 200 条并回收孤儿文件；文件删除失败（非 ENOENT）保留索引下轮重试。备份原子写入 `VACUUM INTO` 快照、附件目录与 manifest（行数 / 文件数 / integrity_check），重复目标与源=目标直接拒绝。
- **后果**：一期单实例本地磁盘；配额与上传限流尚未实现，需在部署文档与后续维护任务中约束。MIME 白名单只校验客户端声明值，不替代内容嗅探。
- **复核点**：接入对象存储、需要在线预览或配额告警时重新评估。

### ADR-034 回收站物理清理

- **背景**：回收站只做软删除会让任务、列表、分组、标签无限累积；2–5 人共享场景下查询与备份成本持续上升。
- **决策**：超过 `TRASH_RETENTION_DAYS`（默认 30 天）的软删除任务 / 列表 / 分组 / 标签 / 步骤由提醒 tick 物理清理；未过期条目不动，但过期列表会级联清理其全部任务（计数单列 `cascadedTasks`）。任务 / 列表删除会级联删除附件索引，文件由附件孤儿清理回收。每次清理写 `audit_log`（system / trash_purge，含 cutoff 与计数），并提供 `?dryRun=1` 预演。
- **后果**：清理后不可恢复；保留期可按部署调整。清理失败只告警，不阻塞提醒与其他维护。
- **复核点**：需要法定保留、审计归档或更短保留期时重新评估。

### ADR-035 国际化方案

- **背景**：M5 需要 zh-CN / en-US 运行时切换；本地账号与 PWA 无多语言 SEO 需求，URL 不应带语言前缀。
- **决策**：使用官方 `@nuxtjs/i18n`（10.x），`strategy: 'no_prefix'`、默认 `zh-CN`；关闭浏览器语言自动检测，语言存 `caomei-todo-locale` cookie；根组件在 SSR 前按 cookie `setLocale`，设置页切换后立即生效并持久化；`html lang` 随 locale 更新。
- **后果**：URL 不区分语言；首次访问固定 zh-CN。语言包放 `i18n/locales/`，新增文案必须先补两语言键。
- **复核点**：需要多语言 SEO、RTL 或社区翻译平台时重新评估。

### ADR-036 列表背景：预设随包、自定义入卷、单列表一张

- **背景**：M6.1.1 需要列表头背景，且不能把用户上传文件写进数据库或随包资源，也不能在替换后留下孤儿文件。
- **决策**：预设 8 张为项目自绘 SVG（`preset:*`，`public/backgrounds/`），不写数据目录、不入备份、不删除；自定义为 `custom:<uuid>.<jpg|png|webp>`，存 `LIST_BACKGROUNDS_DIR`（默认 `./data/list-backgrounds`，容器固定 `/data/list-backgrounds`），纳入备份清单；单列表仅一张，替换 / 清除时删除旧文件；读取需 viewer，写入需 editor；文件缺失或加载失败回退纯色头部。
- **后果**：背景键存 `lists.background_key`；备份集多 `.backgrounds` 目录与 manifest 字段；软删除保留文件，物理清理删除；上传按文件头校验类型与 5MB 上限。
- **复核点**：开放公开分享、需要 EXIF 剥离、或背景存储迁移到 S3 时重新评估。

### ADR-037 个人中心：头像入附件卷，邮箱能力依赖邮件服务

- **背景**：设置页账户区只有邮箱、名称与退出，缺少可编辑资料和头像；一期没有 SMTP / 邮件服务，不能假装完成邮箱验证或找回密码。
- **决策**：新增 `/profile` 个人中心，支持头像上传 / 移除、显示名称修改、邮箱与验证状态展示、修改密码；头像存 `AVATARS_DIR`（默认 `ATTACHMENTS_DIR/avatars`，随附件备份），`user.image` 存 `/api/users/<id>/avatar?v=<时间戳>`；上传只接受 JPEG / PNG / WebP（默认 5MB 上限，`AVATAR_MAX_SIZE_MB` 可配为 1–20MB，服务端按文件头嗅探并剥离元数据）；邮箱验证、修改邮箱与找回密码依赖邮件服务，本期只展示状态并明确不可用。
- **后果**：新增 `AVATARS_DIR`、`AVATAR_MAX_SIZE_MB` 与 `/api/profile/avatar`、`/api/profile/avatar-config`、`/api/users/[id]/avatar`；备份集通过 attachments 目录包含头像；个人中心不承诺邮件能力。
- **复核点**：接入 SMTP 后补邮箱验证、改邮箱与找回密码；头像迁移到 S3 或需要跨设备同步时重新评估。

### ADR-038 E1 复评结论：继续自研（2026-12-19 用户决定）

- **背景**：立项文件 §3 的退出条件 E1 要求对比 Vikunja + CalDAV，判断提醒可靠性、迁移成本与日常体验是否明显不足。2026-12-07 与 2026-12-10 两次暂缓后，用户于 2026-12-19 给出实际使用反馈与方向结论。
- **决策**：**继续自研**，明确排除转向 Vikunja + CalDAV；现阶段不再在「自研还是替代」上卡住；未来若重新评估 E1，另立评估并取得用户确认后再启动。
- **依据**：用户决策（2026-12-19）。使用反馈背景见 [E1 复评结论](14-e1-review.md)。
- **后果**：M7.3.1 关闭；M7.4 可启动多库可移植预研，但不切换默认 SQLite；Vikunja 仍留在参考实现与许可清单中仅作对照；不迁移数据，不扩展本次范围。
- **复核点**：用户主动要求重新评估；或出现 E3 / E4 等退出条件信号时，按立项文件 §3.2 的对应条件处理（降级 / 冻结）；若需要重新开启 E1 评估，另立评估并取得用户确认。

### ADR-039 维护者 CLI 用户清理两阶段（匿名化 / 物理清理）

- **背景**：K1.3 在 M10 仅交付重置密码与软删除边界（`delete` = 禁用 + 撤销会话 + 保留数据）；用户 2026-12-29 单独授权实现匿名化与物理清理，需要在不破坏「删除一律软删除 + 可恢复」默认红线的前提下提供可审计实例清理能力。
- **决策**：清理是两阶段流程：必须先 `user:delete` 软删除，再对 disabled 用户执行 `delete --anonymize` 或 `delete --purge`（互斥）。两者默认 dry-run，`--apply` 必须匹配目标 `--confirm` 且必须显式 `--backup <path>`；写入前用 `backupDatabase`（`VACUUM INTO`）创建备份集，事务失败整体回滚并保留备份；写入 `audit_log`（`user_anonymize` / `user_purge`，仅计数），`audit_log` 历史保留。匿名化删除 session / account / verification / 通知通道 / 推送订阅 / 测试日志、改写 user 身份与头像并保留任务 / 列表 / 附件 / 成员 / 偏好；已匿名化账号禁止 `enable` / `reset-password`。物理清理删除用户自有列表 / 任务 / 附件索引 / 提醒 / 标签 / agent 等与 auth 行，保留其他用户列表 / 任务，仅清理成员 / 邀请 / 共享通知 / 任务指派引用并脱敏或删除 `change_log`；事务提交后按数据库收集的明确路径逐个 `unlink` 附件 / 背景 / 头像文件（失败计数、保留备份可恢复）。不直接调用 better-auth 物理删除用户（避免 `ON DELETE CASCADE` 不可控级联），不裸删 SQLite / WAL 文件。
- **后果**：默认 `delete` 语义不变；新增 `--anonymize` / `--purge` 与 `--backup` 必需参数；CLI 输出与 JSON 只含计数与文件计数；`audit_log` 保留并新增系统审计条目；`change_log` 对其他用户自有列表保留同步历史、仅将 actor 置 NULL；清理文件在提交后清理，极端崩溃场景的附件 / 背景孤儿可由既有维护 tick 对账清理，头像需按备份人工核对。
- **复核点**：引入多实例共享写、对象存储或需要保留期 / 多档匿名化策略时重新评估；若未来提供管理后台，复用同一服务层与确认 / 备份约束。

## 3. 事实修正

> 原始四份材料中的过时或冲突信息，以本表为准。置信度标注用于区分"已核实"与"工程判断"。

| # | 原说法 | 现状 | 影响 | 置信度 |
| --- | --- | --- | --- | --- |
| 1 | caomei-ui 1.1.0 | **1.6.0**（仓库 `package.json`、Git tag、npm 实测，2026-12-05 发布） | 依赖面收敛为 `^1.6.0`；移动组件、手势、虚拟列表与主题能力按 1.6.0 评估 | 高 |
| 2 | caomei-ui + PrimeVue | 只用 caomei-ui | 去掉 PrimeVue，避免双库 | 高 |
| 3 | 架构文档用 Postgres，立项文件用 SQLite | 一期仅 SQLite；Postgres / MySQL 二期可选 | 统一 ADR-002；一期不承担多库测试成本 | 高 |
| 4 | 多通道用 Apprise | push-all-in-one 4.6.1（MIT，自有） | 去掉 Python 依赖 | 高 |
| 5 | MCP 包 `@modelcontextprotocol/typescript-sdk` | npm 包为 `@modelcontextprotocol/server` 2.4.0（1.x 为 `@modelcontextprotocol/sdk`） | 依赖名与示例更新 | 高 |
| 6 | caomei-auth OIDC 是否支持外部应用未评估 | 已支持应用注册、授权码流程、userinfo | 二期接入可行，但本期先本地账号 | 高 |
| 7 | caomei-ui 移动端"适配桌面与移动端" | 1.6.0 已提供 ActionSheet / Cell / List / Tabbar / NavBar / SearchBar / Picker / SwipeAction / PullRefresh / InfiniteScroll / DragSort / VirtualList、安全区与触摸密度；仍不提供日历事件视图与分组虚拟列表 | 移动壳用现成组件；剩余组合缺口应用层组合或提上游 | 高 |
| 8 | Nitro `scheduledTasks` 可用 | 官方仍标注 experimental | 用外部 cron，不用作主路径 | 高 |
| 9 | iOS 18.4+ Declarative Web Push | 二手资料，未回 Apple 一手文档逐条核实 | 作为实验分支，不设为本期依赖 | 中高 |
| 10 | Tauri 官方无 push 插件 | 原评估未逐一核实版本能力 | 壳层评估时重新核验 | 中 |
| 11 | Linear "人类 assignee 仍负责" | 二手转述 | 作为设计参考，不作为事实依据 | 中 |
| 12 | To Do 导出格式与限制 | 官方称退役前提供，尚未公布；Graph API 现已可用 | 先用 Graph 映射，官方工具发布后补差异 | 高 |
| 13 | 提醒接收者应是责任人而非 assignee | 工程判断，无外部规范 | 写入需求 FR-REM-09 | 中 |
| 14 | AI 任务不占日历时间块 | 产品判断 | 写入架构；允许未来争议 | 中 |
| 15 | Windows Web Push"页面级即可"（隐含必达） | 浏览器运行时可用；退出 / 休眠会延迟 | 按尽力送达设计，加兜底与文案 | 中高 |
| 16 | "全局快捷键 ≤ 3 秒" | 纯 PWA 无系统级热键 API | 改为应用内 / 系统快捷方式 | 高 |
| 17 | To Do 的 Graph API 只支持工作 / 学校账号 | v1.0 委托权限明确支持个人 Microsoft 账户的 `Tasks.Read` / `Tasks.ReadWrite` | 个人迁移可行 | 高 |
| 18 | 附件无法通过 API 迁移 | v1.0 `taskFileAttachment` 支持 list / get；`contentBytes` 需单独 get | 附件可迁移 | 高 |
| 19 | My Day / 列表分组 / 手动排序可通过 API 读取 | v1.0 资源未暴露；`wellknownListName` 只有 default / flagged | 会丢失；官方导出若支持则补，否则手工重建 | 中高 |
| 20 | Graph API 与 App 同日 2027-06-30 下线 | 官方：API / 同步"separate, later timelines"，日期未公布 | 一次性迁移可用，不做长期同步 | 高 |
| 21 | 共享成员与列表主题可由 API 读取 | 只有 `isShared`；无成员 / 角色 / 主题字段 | 需手工重建 | 中高 |
| 22 | caomei-ui 1.5.0 只有响应式基线 | 1.6.0 已含移动组件、手势、虚拟列表、安全区、触摸密度、主题预设、暗色与动效轴 | 原移动缺口表作废；见 [06](06-caomei-ui-reevaluation.md) | 高 |
| 23 | To Do 的列表能力只有清单与任务 | To Do 1.63 起有列表分组；2.0 起每个列表可选主题色 / 背景图；1.32 起共享；1.62 起共享指派 | 最小对齐含分组、emoji、纯色；背景图 P1 | 高 |
| 24 | 我的一天是一个普通清单 | 每晚重置；未完成项回到全部任务并在次日建议中出现 | 本项目按日期存 `my_day_on`，跨天保留历史 | 高 |
| 25 | To Do 智能清单只有重要 / 已计划 | 含我的一天 / 重要 / 已计划 / 全部 / 已完成；分配给我依赖 Planner；标记邮件依赖 Outlook | 本项目做前五个；后两个不做 | 高 |
| 26 | To Do 没有键盘快捷键 | 官方提供 `Ctrl+N/L/T/D/F/R/1`；这些组合在浏览器中是新窗口 / 新标签 / 收藏 / 查找 / 刷新 / 切标签 | 不直接移植；P0 基线改为 `Alt+N/L/M/Enter/S/1` 与 `/`，单字符快捷键可关闭 | 高 |
| 27 | To Do 标签是独立对象 | 官方文档把 `#hashtag` 列在 Web 专属段落；Graph 另有 Outlook `categories` | 本项目做独立标签 + 标题识别；跨平台差异待实测 | 中高 |
| 28 | To Do 只是功能列表，没有视觉规范 | 2.0 设计缩小列表头、增加主题色 / 背景图、暗色；桌面三栏、移动抽屉 | 作为视觉基线；不像素复刻 | 高 |
| 29 | To Do 的附件限制未知 | 1.49 更新说明写单任务 25MB，当时仅个人清单 | 本项目本地附件另定上限；迁移时按实际下载 | 中 |
| 30 | caomei-ui 1.5.0 已提供 SwipeAction / DragSort / SearchBar / List / NoticeBar / PullRefresh / InfiniteScroll / VirtualList | 不成立：1.5.0 为 91 个组件，不含上述 8 个；它们随 1.6.0（2026-12-05）发布；1.5.0 也只有 10 种语言 | 上一版评估提前计入了 1.6.0 开发期能力；依赖面与文档按 1.6.0 落位 | 高 |
| 31 | 控件边框可以用 `--caomei-color-border` | 该 token 对白底 1.24:1、暗色 1.38:1，只适合装饰分隔线；控件边界用 `--caomei-color-control-border`（3.41 / 3.49:1） | 写入 [07 §6.4](07-microsoft-todo-parity.md#64-色彩语义) 与 [08](08-ui-design-audit.md) | 高 |
| 32 | caomei-ui 1.6.0 | **1.7.0**（npm 实测，2026-12-12 发布） | 依赖面收敛为 `^1.7.0`；采用模态实例级 `zIndex` 修复抽屉内弹窗层级；完整视觉基线未漂移 | 高 |
| 33 | 架构 §14.2 使用 `NUXT_PUBLIC_SITE_URL` | 运行期只读取 `APP_URL`；`NUXT_PUBLIC_SITE_URL` 未被代码读取 | 按 `APP_URL` 配置，避免登录 origin 与 MCP 基址错误 | 高 |
| 34 | 架构 §14.1 写 `node:24-bookworm-slim` | Dockerfile 使用 `caomeiyouren/alpine-nodejs` + `alpine-nodejs-minimize` | 文档按实际镜像更新；基础镜像建议 pin digest | 高 |
| 35 | 升级流程第 1 步"自动备份" | 代码没有内置自动备份；`scripts/backup-database.mjs` 为手动脚本 | 升级前由部署者手动备份，或用宿主机 cron / systemd timer | 高 |
| 36 | Compose 默认从本地 `build: .` 构建 | 生产默认使用预构建 `image`；本地构建由 `docker-compose.build.yml` 叠加，产出 `:local` 镜像 | 生产不在服务器上构建，部署更快且可按 tag 回滚 | 高 |
| 37 | 架构 §5.7 要求 ID 统一 `varchar(36)`、不使用部分索引、自增交给 TypeORM | 现有迁移使用 `text` 主键与短文本列；`idx_tasks_source_uid` 为部分索引；`change_log.seq` 使用 `AUTOINCREMENT`；布尔列以 `integer` 0/1 存储并配合 `= 1/0` | M7.4.1 审计登记为 Postgres / MySQL 适配阻断；见 [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md) | 高 |
| 38 | caomei-ui 1.7.0 需手动 `zIndex` 修复抽屉内弹窗层级、字段焦点需覆盖 token | **1.8.0**（npm 实测，2026-12-19 发布）：`Dialog` / `Drawer` 默认按打开顺序自动分层，锚定浮层从触发层派生，`Toast` / `Image` 置顶；文本控件默认中性焦点（文本色边框 + 12% 中性微光） | 依赖面收敛为 `^1.8.0`；移除 5 处 `:z-index="1003"` 与字段焦点 token 覆盖；完整视觉基线复核并重采 `InputNumber` 步进宽度变化的 10 张 reminder-card 基线；见 [UI 审计](../audits/2026-12-19-ui-caomei-ui-1.8.md) | 高 |
| 39 | caomei-ui 最新版为 1.8.0；全屏 Dialog 仍由使用方实现；MultiSelect 宽度需双变量覆盖 | **1.9.1**（npm 实测，2026-12-26 发布）：1.9.0 新增 Dialog `maximizable`、Select / AutoComplete `required`、`--caomei-z-global`、DataTable `tableStyle`、Rating 半星 24px 目标，并修复 MultiSelect 宽度上限派生；1.9.1 修复 DataTable 分页回写与 reduced-motion 加载指示；无破坏性 API；Node engines 收紧为 `^22.13.0 \|\| >=24` | 依赖面收敛为 `^1.9.1`；复核后无应用层代码适配：`--caomei-select-max-width` 覆盖保留且本仓无多选双变量写法，无全屏 Dialog / FormItem / DataTable / Rating / MultiSelect 用法；`engines.node` 与 README / 部署文档对齐；视觉基线 5/5 通过且无需重采；见 [UI 审计](../audits/2026-12-26-ui-caomei-ui-1.9.1.md) | 高 |
| 40 | caomei-ui 最新版为 1.9.1；FormItem 标签聚焦与移动端窄屏边界待上游修复 | **1.9.2**（npm 实测，2027-01-02 发布）：FormItem 标签点击跳过隐藏控件聚焦可见控件；`SelectButton` ≤768 档超长标签段内折行、`Slider` 极窄容器轨道最小宽收敛；无公共 props / events / slots / CSS 变量 / 类名变更、无 BREAKING；运行时 `reka-ui` 2.13.1、`@tanstack/vue-table` 9.3.8；downstream-compat 6/6 success | 依赖面收敛为 `^1.9.2`；本仓未使用 FormItem / SelectButton / Slider，复核无应用层适配；`minimumReleaseAgeExclude` 窗口更新为 `caomei-ui@1.9.2`；视觉基线 5/5 通过且无需重采；见 [UI 审计](../audits/2027-01-02-ui-caomei-ui-1.9.2.md) | 高 |

## 4. 参考实现与许可

| 项目 | 用途 | 许可 | 使用方式 |
| --- | --- | --- | --- |
| OpenTodoApp/OpenTodo | 数据模型、同步冲突思路 | AGPL-3.0 | 只读设计，不复制代码 |
| ridafkih/keeper.sh | 日历抽象与 MCP 工具设计 | AGPL-3.0 | 只读设计，不复制代码 |
| Kozea/Radicale | CalDAV 服务端参考 | GPL-3.0 | 可作为旁挂服务评估，不直接改代码分发 |
| Vikunja | 迁移与功能对照 | AGPL-3.0 | 作为退出方案的对照 |
| caomei-ui | 组件与响应式基线 | MIT | 直接依赖；缺口提上游 |
| push-all-in-one | 多通道推送 | MIT | 直接依赖 |
| momei | Web Push、TypeORM 多库、PWA 配置 | 私有项目 | 复用模式，不复制业务代码 |

## 5. 待验证清单

| 编号 | 假设 | 验证方式 | 截止点 | 负责人 |
| --- | --- | --- | --- | --- |
| V1 | better-sqlite3 可稳定运行在 Nitro Docker 镜像 | 构建 + 启动 + CRUD + 备份 | M0 | 开发 |
| V2 | 外部 cron 每分钟调用不丢触发 | 连续 72 小时运行，核对 fire 与发送记录 | M2 | 开发 |
| V3 | Android Chrome 后台推送可靠 | 真机一周，记录到达时间与失败原因 | M2 | 主用户 |
| V4 | iOS 主屏 PWA 可正常使用 | 真机手动清单 | M4 | 主用户 |
| V5 | Declarative Web Push 可用 | iOS 18.4+ 真机；无 SW 场景 | M4 | 主用户 |
| V6 | MCP SDK 2.x 的 transport 与工具注册 | 最小 server 跑通 stdio + HTTP | M3 | 开发 |
| V7 | Thunderbird / Apple 提醒对 RFC 9253 的支持 | 实测 L2 关联 | M4 | 主用户 |
| V8 | push-all-in-one 飞书 / 邮件通道稳定 | 发送测试消息，统计失败率 | M2 | 开发 |
| V9 | To Do 导出字段可完整映射 | 用真实导出文件逐项核对 | M1 前 | 主用户 |
| V10 | 双实例 claim 只发一次 | 并发脚本 + 数据库断言 | M2 | 开发 |

## 6. 变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-11-19 | v1.0 | 初版：整合四份材料，落定六项裁定，建立 ADR 与事实修正表 |
| 2026-11-19 | v1.1 | 数据库一期收敛为 SQLite，Postgres / MySQL 二期；caomei-ui 依赖面改为 1.x |
| 2026-11-19 | v1.2 | 新增 Microsoft Graph 只读迁移调研与 ADR-021；迁移入口进入 M1 |
| 2026-12-04 | v1.3 | caomei-ui 复核为 1.5.0；移动缺口表作废；新增 ADR-022 与 To Do 对标事实修正 |
| 2026-12-06 | v1.4 | caomei-ui 复核为 1.6.0；修正 1.5.0 能力被提前计入；新增浏览器快捷键与控件边框两条事实修正；设计阶段 UI 审计 |
| 2026-12-06 | v1.5 | 新增 ADR-023 独立推送 SW、ADR-024 提醒软停用、ADR-025 测试提醒日志 |
| 2026-12-07 | v1.6 | 新增 ADR-026 任务指派记录独立成表 |
| 2026-12-07 | v1.7 | 新增 ADR-027 MCP 写操作幂等表 |
| 2026-12-07 | v1.8 | 新增 ADR-028 预算语义与参考单价表 |
| 2026-12-08 | v1.9 | 新增 ADR-029 列表成员多态 + 软删除、邀请码哈希存储 |
| 2026-12-08 | v2.0 | 新增 ADR-030 共享写权限矩阵 |
| 2026-12-08 | v2.1 | 新增 ADR-031 移动列表只清除人类指派 |
| 2026-12-08 | v2.2 | 新增 ADR-032 共享变更通知聚合 |
| 2026-12-09 | v2.3 | 新增 ADR-033 附件本地存储与软删除 |
| 2026-12-09 | v2.4 | 新增 ADR-034 回收站保留期清理 |
| 2026-12-09 | v2.5 | 新增 ADR-035 国际化方案 |
| 2026-12-09 | v2.6 | 新增 ADR-036 列表背景存储与备份语义 |
| 2026-12-12 | v2.7 | caomei-ui 升级到 1.7.0；采用实例级 `zIndex` 修复抽屉内弹窗层级；完整视觉基线复核通过 |
| 2026-12-14 | v2.8 | 修正部署文档事实：`APP_URL` 取代未读取的 `NUXT_PUBLIC_SITE_URL`；基础镜像按实际 Dockerfile 更新；明确无内置自动备份 |
| 2026-12-15 | v2.9 | Compose 生产默认改用预构建镜像；本地构建改由 `docker-compose.build.yml` 叠加 |
| 2026-12-15 | v3.0 | 新增 ADR-037：个人中心、头像存储与邮箱能力边界 |
| 2026-12-17 | v3.1 | 修正 ADR-023 实现注意事项：校验 `getRegistration('/push/')` 返回的 scope，避免订阅绑定到根 Workbox worker |
| 2026-12-19 | v3.2 | 新增 ADR-038：用户决定 E1 复评结论为继续自研（排除转向 Vikunja + CalDAV）；关闭 M7.3.1 |
| 2026-12-19 | v3.3 | 新增事实修正 #37：记录迁移实现与架构 §5.7 可移植性清单的偏差；M7.4.1 审计登记多库阻断与工作量 |
| 2026-12-19 | v3.4 | caomei-ui 升级到 1.8.0；移除手动弹窗层级补丁与字段焦点覆盖，采用默认浮层堆栈与中性焦点；完整视觉基线复核并重采 InputNumber 变更 |
| 2026-12-26 | v3.5 | caomei-ui 升级到 1.9.1；新增事实修正 #39（Dialog `maximizable`、`required`、`--caomei-z-global`、DataTable `tableStyle`、MultiSelect 宽度修复、Node engines 收紧）；复核无应用层适配，视觉基线 5/5 通过 |
| 2026-12-29 | v3.6 | 新增 ADR-039：维护者 CLI 用户清理两阶段（软删除 → 备份 / 确认的匿名化或物理清理）；同步 e2e hydration 迁移范围 |
| 2027-01-02 | v3.7 | caomei-ui 升级到 1.9.2；新增事实修正 #40（FormItem 标签点击聚焦可见控件、SelectButton / Slider 窄屏边界修复、reka-ui / vue-table 传递更新、无 BREAKING）；复核无应用层适配，视觉基线 5/5 通过 |
