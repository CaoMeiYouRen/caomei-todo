# caomei-todo 里程碑

> 版本：v1.13 │ 日期：2026-12-24 │ 关联：[立项文件](00-charter.md) · [需求与验收](01-requirements.md) · [迁移调研](05-migration-microsoft-todo.md) · [caomei-ui 评估](06-caomei-ui-reevaluation.md) · [To Do 对标](07-microsoft-todo-parity.md) · [UI 设计审计](08-ui-design-audit.md) · [当前阶段待办](../plan/todo.md) · [Backlog](../plan/backlog.md) · [阶段索引](../plan/roadmap.md)
> 估算是"业余时间"口径，单位为工作日；每个里程碑结束必须过验收门，不通过不进入下一个。

## 1. 总览

```text
M0 脚手架 ──► M1 核心 CRUD + 离线 ──► M2 提醒 ──► M3 AI + MCP ──► M4 互操作 + 打磨 ──► M5 共享 ──► M6 对齐补完
                  │                      │
                  └─ To Do 迁移门 ────────┴─ 退出条件 E1 检查
```

| 里程碑 | 主题 | 估算 | 关键风险 |
| --- | --- | --- | --- |
| M0 | 能登录、能部署、能安装 | 3–5 天 | Docker 中的 SQLite 原生依赖 |
| M1 | 能替代 To Do 的日常 CRUD | 14–20 天（含迁移工具 3–5 天、To Do P0 对齐约 2 天） | 离线同步与迁移映射 |
| M2 | 提醒准时且不重复 | 5–8 天 | 真机推送与 cron 稳定性 |
| M3 | AI 能接活、能验收 | 10–15 天 | MCP SDK 2.x 与成本控制 |
| M4 | 数据能出去、体验能收口 | 6–10 天 | CalDAV 复杂度与 iOS |
| M5 | 小范围共享 | 10–12 天 | 权限、共享指派与提醒 |
| M6 | 对齐补完与本机收口 | 28–32 天 | 复制列表的标签隔离、恢复覆盖保护、F6 可拦截性 |
| M7 | 质量、发布与回归收口 | 32–36 天 | CI / 发布链、多库预研与真实环境验收准备 |
| M8 | 数据迁入与边界收口 | 4–8 天 | Microsoft Graph 语义 / 外部凭据、M7 遗留外部动作 |

M7 之后进入二期：Postgres / MySQL、caomei-auth OIDC、壳层评估等，见 §11；M8 先处理用户数据迁入与 M7 边界收口，见 §12。一期只交付 SQLite。

## 2. 通用完成定义（DoD）

每个里程碑都必须满足：

1. 需求文档中对应编号的验收要点全部通过。
2. `lint` / `lint:css` / `lint:md` / `typecheck` / `test` / `build` 全绿。
3. 新增核心逻辑有单测；关键路径有 E2E。
4. 数据库变更带 migration；一期在 SQLite 上验证，二期再加 Postgres / MySQL 矩阵。
5. 文档同步：架构、需求、决策三者与实现一致。
6. 有可回滚方案（迁移前备份；镜像可回退）。
7. 不引入未登记的依赖；新增依赖说明理由与许可。

## 3. M0 脚手架

**目标**：三端能打开同一账号，能安装为 PWA，能一键部署。

> 当前执行明细见 [当前阶段待办](../plan/todo.md)；未授权候选见 [Backlog](../plan/backlog.md)。

**范围**

- Nuxt 4 + TypeScript strict + caomei-ui `^1.8.0` Nuxt 模块 + Pinia + Zod。
- 主题基线：亮 / 暗 / 跟随系统、`data-density="touch"`、安全区 token、主题预设或品牌 token。
- TypeORM + SQLite（WAL）初始化；一期不接 Postgres / MySQL，`DATABASE_URL` 只接受 `sqlite://`。
- 本地账号：首用户创建命令、登录、退出、会话；关闭公开注册。
- 基础布局：桌面侧栏；移动 `CaomeiTabbar` + `CaomeiNavBar` + `CaomeiActionSheet` 骨架；移动端只渲染一个页头。
- 视觉基线：任务行 / 详情 / 列表头 / 移动壳四张，320 / 390 / 768 / 1024 / 1440 / 1920 六档，亮 / 暗各一套；同时复核 [UI 设计审计](08-ui-design-audit.md) 的 finding。
- PWA manifest（`display: standalone`）+ Service Worker 骨架。
- Dockerfile + compose（app + cron 占位）+ 健康检查。
- CI：lint / typecheck / test / build；Dependabot。

**不在范围**

- 任务 CRUD、提醒、AI、共享。

**验收**

| 编号 | 判据 |
| --- | --- |
| M0-A1 | Windows / Android / Web 三端可登录同一账号 |
| M0-A2 | PWA 可安装；断网打开不白屏 |
| M0-A3 | Docker 启动后健康检查通过；SQLite 可读写 |
| M0-A4 | CI 全绿；`tsc --noEmit` 零错误 |
| M0-A5 | 备份命令可执行，恢复后能登录 |
| M0-A6 | 320 / 390 / 768 / 1024 / 1440 / 1920 六档无横向溢出；200% 缩放可用；ActionSheet / Tabbar / NavBar 在移动壳内可用 |
| M0-A7 | [UI 设计审计](08-ui-design-audit.md) 的 blocker 与 warning 在渲染层逐条复查；设计阶段结论未被推翻 |

**停止点**：V1 验证失败（better-sqlite3 无法进镜像）→ 先修镜像（预编译、多阶段保留原生模块）；一期没有 Postgres 退路，不能靠切库绕过。

## 4. M1 核心 CRUD + 离线

**目标**：可以不用 To Do，完成日常的列表与任务管理。

**范围**

- 列表 / 分组 / 任务 / 步骤 / 标签 / 我的一天 / 智能清单。
- 到期与计划时间块分离；重要标记；备注；搜索。
- 列表排序模式（手动 / 到期 / 重要 / 字母 / 创建时间）；emoji + 纯色主题。
- 拖拽排序；批量操作；已完成折叠与回收站。
- 移动手势：`SwipeAction`（完成 / 删除）、`DragSort`（44×44 手柄）、`PullRefresh`；1000 条基准后再决定是否上 `VirtualList`。
- 快速添加 + 基础自然语言解析（日期、时间、`#列表`、`!重要`）。
- To Do P0 对齐：任务行、详情面板、列表头视觉基线；桌面快捷键；清单见 [07 §5.1](07-microsoft-todo-parity.md)。
- 增量同步：`change_log`、`/api/sync/pull`、`/api/sync/push`、`op_id` 幂等。
- 离线：Dexie 镜像 + outbox + 自动重试 + 冲突提示。
- JSON 导出 / 导入；ICS 导出（VTODO）。
- Microsoft Graph 只读迁移工具：清单 / 任务 / 步骤 / 分类 / 重复 / 提醒 / 附件；输出原始 JSON + 规范化导入包 + 警告。
- 重复任务：RRULE + 时区 + occurrence 完成 / 跳过。

**前置门槛**

- **G-M1-1**：拿到官方导出样本（若已发布），**或** 用 Graph 工具对真实个人账号完成一次全量导出；"不可得"项必须有明确记录。
- **G-M1-1A**：确认应用注册支持个人 Microsoft 账户，`GET /me/todo/lists` 能成功返回。
- **G-M1-2**：明确"我的一天"跨天行为与已完成任务的保留策略。

**验收**

| 编号 | 判据 |
| --- | --- |
| M1-A1 | 飞行模式可新增 / 修改 / 完成；恢复后 30 秒内同步且不重复 |
| M1-A2 | 同一 `opId` 提交两次只产生一条记录 |
| M1-A3 | 完成一次重复任务后，下一次仍存在 |
| M1-A4 | 春季夏令时当天，重复任务时间不偏移 |
| M1-A5 | 导出的 ICS 可被 Thunderbird 读取，时间无偏移 |
| M1-A6 | JSON 导出 → 清库 → 导入，任务数 / 步骤数 / 标签数一致 |
| M1-A7 | 拖拽排序在两端一致；刷新不回到旧顺序 |
| M1-A8 | Graph 导出 → 导入后，清单 / 任务 / 步骤 / 附件计数一致（允许列出的已知丢失项） |
| M1-A9 | 10 条重复规则与 10 条提醒抽查通过；不可映射项进入警告报告 |
| M1-A10 | To Do P0 清单（[07 §5.1](07-microsoft-todo-parity.md)）逐项通过；320 / 390 / 768 / 1024 / 1440 亮暗基线无溢出 |

**停止点**：字段映射无法覆盖关键字段（例如重复规则或提醒），先补映射方案，不进入 M2。Graph 不可得的 My Day / 分组 / 排序 / 共享成员不阻塞 M1，但必须在导入报告中列出。

## 5. M2 提醒

**目标**：手机关屏准时收到；桌面在浏览器运行时收到；重启与多实例不重复。

> 当前执行明细见 [当前阶段待办](../plan/todo.md)；未授权候选见 [Backlog](../plan/backlog.md)。

**范围**

- 提醒规则：相对到期、相对计划开始、绝对时间；多通道顺序。
- 物化 `reminder_fires`；每日扩展窗口；过期清理。
- 内部 tick 端点 + 外部 cron；claim；退避；状态机。
- Web Push：VAPID、订阅管理、通知点击、隐私默认。
- 降级：push-all-in-one（飞书 / Server 酱 / 邮件 / ntfy）。
- 回执与升级；订阅健康（404/410、30 天清理）。
- 每日 Markdown 镜像（`tasks.md`），可 git 版本化。
- 测试提醒入口与投递记录。

**前置门槛**

- **G-M2-1**：V2（cron 72 小时）与 V10（双实例）验证通过。
- **G-M2-2**：至少一个真实设备完成端到端提醒。

**验收**

| 编号 | 判据 |
| --- | --- |
| M2-A1 | Android 锁屏准时收到通知；点击打开对应任务 |
| M2-A2 | 服务重启后不重发已发送的提醒 |
| M2-A3 | 两个 worker 并发只产生一次投递 |
| M2-A4 | 主通道失败后按配置升级到第二通道 |
| M2-A5 | 锁屏通知默认不含任务标题 |
| M2-A6 | 404 / 410 订阅被清理；30 天未续订被清理 |

**退出条件检查（E1）**

- 与 Vikunja + CalDAV 对比：提醒可靠性、迁移成本、日常手感。
- 若明显不如，停止自研，执行退出方案。

## 6. M3 AI + MCP

**目标**：自然语言派活 → 任务落库 → agent 执行 → 人类验收。

**范围**

- Agent principal：创建、token、scope、预算、审计。
- 指派：上下文快照、验收标准、`blocked_on_agent` / `awaiting_human`。
- 运行记录：`ai_runs`（model、tokens、cost）、attempt、失败重试。
- 产出物：artifacts（URL / 文件 / 摘要 / diff）。
- MCP server：7 个工具、stdio + HTTP、`client_request_id` 幂等、结论式返回。
- AI 反向派活（可后置到 M5）。
- 成本汇总与预算拦截。

**前置门槛**

- **G-M3-1**：MCP SDK 2.x 最小 server 跑通 stdio 与 HTTP（V6）。
- **G-M3-2**：确定模型单价表与预算口径。

**验收**

| 编号 | 判据 |
| --- | --- |
| M3-A1 | "帮我调研 X 并写一页摘要" → 任务落库 → agent 执行 → `awaiting_human` |
| M3-A2 | 人类确认前任务不会变成 `done`；驳回可重新执行 |
| M3-A3 | `ai_runs` 有 tokens / cost / model；月度汇总正确 |
| M3-A4 | 同一 `client_request_id` 重复调用不产生重复任务 |
| M3-A5 | MCP HTTP 无 token 被拒绝；越权 scope 被拒绝 |
| M3-A6 | 提醒发给人类责任人（assignee 或列表 owner），而不是 agent |

**退出条件检查（E2）**

- 剩余组合缺口（日历事件视图、分组虚拟列表 + 拖拽、ActionSheet 多档高度）已在应用层重复实现 3 次以上，且上游 1 个月无响应，评估转向。

## 7. M4 互操作与打磨

**目标**：数据能出去，第三方客户端能读；日历、体验与移动 Web 收口；性能与视觉基线可复查。

> 2026-12-07 用户裁定：本轮**不做 CalDAV**（留 Backlog B16），**不做 iOS 专项**（M4-A3 留 Backlog B25）；M4-A2 / A3 顺延。其余范围按本表执行。

**范围**

- CalDAV 评估与实现（最小 VTODO 或旁挂）；RFC 9253 关联（实测后）。
- 日历视图（L1）：渲染到期与计划时间块；AI 任务不占时间块；事件视图按 caomei-ui 官方配方在应用层实现。
- ICS 导入（至少自家导出文件）。
- 我的一天的建议（规则版）；智能日期识别高亮与设置。
- 列表背景图（预设 + 可选自定义）；暗色遮罩与对比度。
- iOS 主屏引导与通知能力检测；Declarative Web Push 实验。
- 桌面推送边界文案（浏览器退出 / 休眠时的延迟说明）。
- 移动壳打磨：ActionSheet / SwipeAction / DragSort / PullRefresh / 安全区 / 触摸密度；保留可见按钮兜底。
- 性能与可访问性收口。
- 壳层评估报告（不承诺实现）。

**前置门槛**

- **G-M4-1**：Thunderbird 与 Apple 提醒至少一个读通 ICS。
- **G-M4-2**：iOS 真机主屏可用（V4）。本轮不做 iOS 专项，顺延 Backlog B25。

**验收**

| 编号 | 判据 |
| --- | --- |
| M4-A1 | 第三方客户端能读导出的 VTODO，字段完整 |
| M4-A2 | 若启用 CalDAV，至少一个客户端可读写且冲突可解释 |
| M4-A3 | iOS 主屏可登录、增删任务、离线打开 |
| M4-A4 | 移动端关键操作触摸目标 ≥ 44×44 |
| M4-A5 | 桌面与移动的 E2E 基线无回归 |
| M4-A6 | 移动壳全部由 caomei-ui 组件组合，没有私有重复组件 |

**停止点**：CalDAV 超过 2 周没有可用端点 → 只保留 ICS 导出，CalDAV 降级为长期候选。

## 8. M5 共享与打磨

> 状态：已归档（有边界），验收见 [M5 验收](../audits/2026-12-09-m5-acceptance.md)，归档见 [M5 归档](../plan/archive/todo-archive-phases-m5.md)。

**目标**：2–5 人共享清单可用，权限清晰。

**范围**

- 共享清单、邀请、成员管理、三档权限。
- 共享清单内指派、"分配给我"、变更通知。
- 共享下的提醒归属与审计。
- 附件（本地默认，S3 可选）。
- en-US 文案同步；日期 / 数字本地化。
- 已完成折叠、回收站清理、性能优化。

**验收**

| 编号 | 判据 |
| --- | --- |
| M5-A1 | 第二个账号能编辑共享清单；viewer 不能改 |
| M5-A2 | 移除成员后其离线写操作被拒绝并提示 |
| M5-A3 | 共享清单的提醒只发给责任人 |
| M5-A4 | 中英文切换无缺失键；日期格式正确 |
| M5-A5 | 附件上传 / 下载 / 删除与备份一致 |
| M5-A6 | 共享指派可见；移动任务到其他列表时指派清除并提示 |

## 9. M6 对齐补完与本机收口

> 状态：已闭环（12 / 12，2026-12-10）。验收见 [M6 验收](../audits/2026-12-10-m6-acceptance.md)，正文归档见 [M6 归档](../plan/archive/todo-archive-phases-m6.md)。

**目标**：把 To Do P1 对齐项与 M5 欠账收口，让列表主题、常规设置、共享只读、离线拒绝、本机恢复与服务端文案在日常使用中无明显断点；不引入二期平台能力。

**范围**

- 列表背景图（预设随包 / 自定义上传，暗色叠层，纯色回退）与列表复制（字段契约、标签按复制者命名空间重映射）。
- 常规设置持久化（顶部添加、星标置顶、完成音、删除确认、快捷键）与周开始。
- viewer 任务详情只读、离线拒绝后引导回列表。
- 本机恢复 CLI 与计数校验（数据库 / 附件 / 列表背景）。
- 服务端错误与通道 registry 文案本地化；F6 焦点切换与 200% 缩放基线。

**验收**

| 编号 | 判据 |
| --- | --- |
| M6-A1 | 背景图、复制、设置、周开始按条目验收通过，亮暗与窄屏无回归 |
| M6-A2 | viewer 在列表与详情均无写入口，直接调用写 API 返回 403 |
| M6-A3 | 离线写被拒后可一键回到列表，outbox 归零 |
| M6-A4 | `db:restore` 恢复后核心表计数与附件 / 背景文件数一致，误覆盖被拒绝 |
| M6-A5 | en-US 下服务端错误与 18 类通道表单无中文 |
| M6-A6 | F6 可切换焦点；200% 缩放无横向滚动与关键截断 |
| M6-A7 | `pnpm check` 全绿；E2E 与视觉基线通过 |
| M6-A8 | 无未处置 critical / high 安全告警；审计记录归档 |

**边界**：真机与通知验收、跨机器恢复、72 小时 soak、外部通道实发均不在本轮，保留 [Backlog](../plan/backlog.md)；Postgres / MySQL / OIDC / S3 / 壳层 / CalDAV 保留在 §11。

## 10. M7 质量、发布与回归收口

> 状态：已归档（16 / 16，2026-12-10 启动，2026-12-19 收口；附 2 项遗留：发布运行阻塞、CodeQL 复扫）。验收见 [M7 验收](../audits/2026-12-19-m7-acceptance.md)，正文归档见 [M7 归档](../plan/archive/todo-archive-phases-m7.md)。用户确认范围 A，并追加 Docker 发布与测试门禁要求。2026-12-19 用户决定 E1 复评结论为「继续自研」，M7.3.1 关闭并解除 M7.4 阻塞（见 [E1 复评结论](14-e1-review.md)）；M7.4.1 审计完成（见 [多库可移植性审计](../audits/2026-12-19-arch-multi-db.md)）；M7.4.2 演练方案草案完成（见 [Postgres 演练方案](15-postgres-rehearsal.md)）。

**目标**：把 CI / 发布链变成可信门禁，清理 M6 审计欠账，用 E1 复评定方向；不新增用户可见功能，平台扩展留到 E1 结论之后。

**范围**：Docker 自动发布与镜像冒烟、测试分层门禁（unit / integration / e2e / visual / smoke）、周回归 CI、M6 审计 follow-up、E1 复评、多库可移植预研、真实环境验收准备包。

**范围外**：Postgres / MySQL / OIDC / S3 / 壳层 / CalDAV 的实际实现；真机、跨机器、soak、外部通道实发与第三方 ICS 的实际执行（只准备 runbook 与证据模板）；任务级 ACL、实时协同。

**依赖**：M6 已闭环；GitHub Actions、Docker / buildx、现有 registry secrets；M6 各专项审计。

**环境要求**：本地与 CI 可跑；Docker 发布使用现有 secrets；E1 使用本机使用记录；多库预研使用 CI service 容器，不切换默认 SQLite。

**新增依赖**：无运行时依赖；CI 可能新增 Docker / Playwright 浏览器安装步骤。

### 10.1 主线与原子条目

| 编号 | 条目 | 验收要点 |
| --- | --- | --- |
| M7.1.1 | Docker 自动发布 | master（代码 / 构建相关路径）触发；质量门通过后才发布；amd64 + arm64 manifest 回读；手动触发保留；`v*` tag 自动发布受 GITHUB_TOKEN 限制，后续由 Release 单独接入（未列入当前阶段） |
| M7.1.2 | 镜像冒烟 | 构建后按 digest 在原生 amd64 / arm64 启动容器：迁移、`/api/health` 200、登录页 200、重启；冒烟校验容器用户不是 root（2026-12-10 起由 M7.2.5 落地）；失败不合并 latest |
| M7.1.3 | 测试分层门禁 | 新增 `test:unit` / `test:integration` / `test:e2e:smoke` / `test:visual` 口径；PR 必跑 unit + integration + Chromium e2e smoke；文档同步 |
| M7.1.4 | 主 e2e 与视觉 CI | 主 e2e 19 条 Chromium 入 CI；视觉 + 200% 截图 artifacts；夜间多浏览器矩阵 |
| M7.1.5 | 周回归 CI | 周五 cron + 手动；完整 e2e / visual / unit / integration / 文档 / i18n / 安全 / 镜像冒烟；失败保留证据并可追踪 |
| M7.1.6 | 进度与容量门禁 | 只有 Review Gate Pass 的条目计入完成数；阶段容量与归档链接可机检；负向用例 |
| M7.2.1 | 背景图 follow-up | EXIF 剥离、并发上传孤儿对账、加载失败探针竞态 |
| M7.2.2 | 列表复制 follow-up | 事务回滚注入、并发标签、文件孤儿清理 |
| M7.2.3 | 恢复 CLI follow-up | 换入失败回滚、全量 storage_key / 目录边界（非抽样） |
| M7.2.4 | 离线拒绝 follow-up | discard 与 in-flight flush 竞态、旧队列 listId 兼容、失败提示 |
| M7.2.5 | 容器非 root | Dockerfile 切非 root + /data 权限，双架构冒烟通过 |
| M7.3.1 | E1 复评 | 使用数据 + Vikunja / CalDAV 对比，2026-12-21 前给出继续 / 转向结论；M8 启动门 |
| M7.4.1 | 多库方言审计 | RETURNING / upsert / 索引 / 事务差异与 repository 边界；不改默认库 |
| M7.4.2 | Postgres 演练方案 | CI service + migration / 核心 e2e 草案；不切换默认库，不承诺二期工期 |
| M7.5.1 | 真实环境 runbook | B03 / B15 / B17 / B18 / B19 / B25 / B27 的可复跑步骤、环境矩阵、证据模板 |
| M7.5.2 | 验收证据模板 | 截图 / 日志 / 计数命名与归档结构；接入 docs/audits 模板 |

### 10.2 验收

| 编号 | 验收点 |
| --- | --- |
| M7-A1 | 合并到 master 的代码改动会自动发布双架构镜像；冒烟失败不产出 latest |
| M7-A2 | PR 必跑 unit / integration / Chromium e2e smoke；受影响视觉基线通过 |
| M7-A3 | 周回归连续 2 次通过并保留 artifacts；失败有人工可见结论 |
| M7-A4 | M6 审计 follow-up 全部有测试或书面豁免；无已知数据丢失竞态 |
| M7-A5 | E1 复评在 2026-12-21 前完成，结论与证据归档，用户确认继续 / 转向 |
| M7-A6 | 多库审计与 Postgres 演练方案完成；默认 SQLite 不变 |
| M7-A7 | 真实环境 runbook 与证据模板可复跑；实际设备 / 凭据结果仍留在 Backlog |
| M7-A8 | `pnpm check` 全绿；无未处置 critical / high 安全告警；文档与审计同步 |

**容量**：16 个原子条目，估算 32–36 人日；单条目 ≤10 代码文件 / ≤800 行新增（生成物与截图不计）。

**风险与缓解**：CI 时长与 flaky → 分层 + 夜间；Docker secrets / registry 失败 → 现有降级与 manifest 回读；E1 结论转向 → M7.2 / M7.5 仍可复用，M7.4 暂停。

## 11. 二期候选（M7 之后）

这些不进 M0–M7 的范围，也不影响已归档阶段验收。启动前单独写 ADR 与验收表。

| 项 | 内容 | 启动条件 |
| --- | --- | --- |
| Postgres | TypeORM 方言适配、migration、CI 矩阵、compose profile、`pg_dump` 备份 | 需要多实例，或 SQLite 锁等待成为常态 |
| MySQL | 同一套实体适配 MySQL 8.0.16+；处理 TEXT 主键、部分索引、CHECK、排序规则差异 | 有明确的 MySQL 部署环境（如共享主机） |
| caomei-auth OIDC | 绑定 / 解绑、`user_id` 稳定、双登录并存 | 第二个协作者加入或需要免密登录 |
| 壳层评估 | Tauri（Windows）/ Capacitor（Android）、托盘、开机自启、系统级热键 | 桌面必达或全局热键成为硬需求 |
| CalDAV 补完 | 若 M4 只交付 ICS，这里补最小 CalDAV 或旁挂桥接 | 第三方客户端读写成为刚需 |
| 附件 S3 | 对象存储、签名 URL、与备份链路整合 | 本地磁盘不够用或多设备附件 |

**二期数据库的验收底线**：

1. 同一套实体可在 SQLite / Postgres / MySQL 上建库、迁移、跑通核心 E2E。
2. 从 SQLite 导出 → 导入新库，任务数、步骤数、提醒数一致。
3. 三种库的备份 / 恢复各演练一次。
4. 不出现只有某一种库能跑的查询；方言差异收敛在 repository 层。

## 12. M8 数据迁入与边界收口

> 状态：已归档（12 / 12，2026-12-24 验收通过；用户已选定方案 A：C3 前置 + C1 主方向，C2 未纳入本阶段）。M8.1 已完成 5 / 5（含 M8.1.5 外部收尾），M8.2 已完成 7 / 7；M8.2.7 真实设备码登录与人工样本核对（样本数 ≥10）由用户 2026-12-24 裁定通过。验收见 [M8 验收](../audits/2026-12-24-m8-acceptance.md)，阶段正文见 [M8 归档](../plan/archive/todo-archive-phases-m8.md)，候选评估见 [候选规划草案](../plan/drafts/2026-12-20-m8-candidate-planning.md)；下一阶段候选见 [2026-12-24 规划草案](../plan/drafts/2026-12-24-next-stage-planning.md)（未立项）。

**目标**：闭合 M7 遗留的发布 / 安全 / PR / issue 边界中可本地完成的部分；交付 Microsoft To Do 一次性只读迁入 CLI、字段映射、保真限制、幂等映射、dry-run、测试与文档。

**范围**：M8.1 M7 遗留收尾（B42 本地复核、B43 本地安全修复核验、PR #3 只读审查、issue #1/#2 分诊、外部动作跟踪）；M8.2 Microsoft To Do 只读迁入（CLI 骨架、Graph 只读导出骨架、字段映射与限制、recurrence 转换、幂等 import-map / dry-run、测试与文档、真实账号联调与样本核对）。

**范围外**：C2 多端同步体验实现（未纳入本阶段）；C4-C7 候选；Docker secrets 修改与 B19 外部通道实发；附件内容下载；运行时 delta / 双向同步；把 Graph 引入应用运行时；不把 Microsoft 账号作为本应用登录方式。

**依赖**：M7 已归档；已有 JSON 导入契约、重复规则引擎与迁移调研；真实 Graph 联调另需用户提供 Entra 应用、个人账号 `Tasks.Read` 授权与样本数据。

**环境要求**：本地 Node / `tsx`；不依赖外部凭据可完成本地 CLI / 映射 / 测试；D3 外部动作已于 2026-12-20 授权并完成；D2（Entra 应用 / 个人账号授权与样本）已于 2026-12-23 导出、2026-12-24 验收通过。

**新增依赖**：无新增运行时依赖（CLI 复用已有 `dayjs` / `rrule` / `tsx`）。

### 12.1 主线与原子条目

| 编号 | 条目 | 验收要点 |
| --- | --- | --- |
| M8.1.1 | B42 发布故障复核与恢复清单 | 记录 50478907058 失败 / arm64 成功 / merge 跳过与历史成功 run；workflow / deploy 本地验证；恢复清单给用户 |
| M8.1.2 | B43 本地安全修复核验与复扫准备 | 验证 MCP ReDoS / workflow permissions 本地修复与测试；记录当时 alert 仍 open，不宣称关闭；准备推送复扫清单（外部闭环见 M8.1.5） |
| M8.1.3 | PR #3 只读审查与合并建议 | 核对 semver override diff 与 PR checks；给用户决策建议；本地阶段不合并（外部闭环见 M8.1.5） |
| M8.1.4 | issue #1/#2 只读分诊与关闭建议 | 确认 bot issue 内容 / 来源与建议；本地阶段不关闭（外部闭环见 M8.1.5） |
| M8.1.5 | 外部收尾执行（D3） | 已完成（2026-12-20）：push `1238cea`、CodeQL 复扫、新发布 run `50587346076`、PR #3 合并 `dda50ae`、issue #1/#2 关闭闭环；未修改 Docker secrets |
| M8.2.1 | CLI 骨架与 raw 导入 / 输出 | `pnpm migrate:mstodo` 参数、raw 目录 / JSON 读写、输出契约、dry-run 不写文件 |
| M8.2.2 | Graph To Do 只读导出骨架 | 只读分页 / checklists / 429 重试 / 同源校验 / token 仅环境变量；不实现 OAuth 登录 |
| M8.2.3 | 字段映射与保真限制 | 清单 / 任务 / 状态 / 重要度 / 日期 / 步骤 / 标签 / 提醒 / HTML 备注；不可得项警告 |
| M8.2.4 | Graph recurrence → RRULE | 六种 pattern 与三种 range；多星期 / 无效规则告警；时区 / DST |
| M8.2.5 | 幂等 import-map / dry-run / 去重 | 重复运行 create 0 / unchanged N；源变更 update；重复源键跳过；损坏映射拒绝 |
| M8.2.6 | 测试与迁移文档 | 单测 + 迁移指南 + 门禁；明确本地 / 外部边界 |
| M8.2.7 | 真实账号联调与样本核对（D2） | 已完成（2026-12-24 用户验收通过）：真实设备码登录与只读导出（脱敏计数：清单 7 / 任务 1677 / 步骤 1467 / 附件引用 0）、人工样本核对完成（样本数 ≥10，不限于 10 条）；未记录真实内容或 token |

### 12.2 验收

| 编号 | 验收点 |
| --- | --- |
| M8-A1 | C3 本地复核与 PR / issue 只读审查完成；外部动作未被擅自执行 |
| M8-A2 | C1 CLI 骨架、raw 读取 / 输出、dry-run 与 import.json 契约可用 |
| M8-A3 | 字段映射、HTML 备注、提醒、重复规则与保真限制有测试与警告 |
| M8-A4 | 重复运行幂等且源变更只标 update；损坏 import-map 拒绝 |
| M8-A5 | `pnpm check` 全绿；独立 Review Gate Pass；文档与规划同步 |

**容量**：12 个原子条目，计划 7 人日（区间 4–8），单条目 ≤10 代码文件 / ≤800 行新增（测试、截图与生成物不计）。

**风险与缓解**：外部凭据 / 授权未到位 → 只完成本地部分并登记阻塞；Graph 规则语义差异 → 警告不猜测、真实样本核对；幂等映射损坏 → 拒绝读取；附件未下载 → 明确警告并保留 raw；不在本轮引入 Graph 运行时依赖。

## 13. 不在里程碑内

- 原生 App、应用商店上架。
- 团队 / 企业功能、SSO、审批流。
- Google / Outlook 双向日历同步。
- 实时协同编辑（CRDT）。
- 多租户 SaaS、计费。
- 语音输入、AI 自动拆解任务等增强功能（可作为 M6 之后的候选）。

## 14. 复盘节奏

| 时间 | 内容 | 产出 |
| --- | --- | --- |
| 每个里程碑结束 | 对照 DoD 与验收表 | 通过 / 不通过；不通过则修复或停止 |
| M2 结束 | E1 退出条件检查 | 继续 / 转向 Vikunja |
| M3 结束 | E2 移动缺口检查 | 继续 / 调整上游策略 |
| 三个月 | 立项文件第 9 节的成功判据 | 继续 / 降级为实验项目 |
| 每季度 | 维护成本、备份恢复演练、依赖安全 | 维护报告 |
