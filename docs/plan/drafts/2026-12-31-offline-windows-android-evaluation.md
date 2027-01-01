# 离线优先、Windows / Android 客户端与账号模型评估（2026-12-31）

> 版本：v0.12 │ 日期：2027-01-02 │ 状态：只读调研与评估；用户已选定方案 D 为未来首选候选、当前继续方案 C（§21）；已确认 §21 Q35–Q40 默认方向，但**暂不授权 P0-D spike（仅设计）**（§21.8）；**不实现运行代码、不执行 spike、不创建阶段、不改 `AGENTS.md`、不 push / 发布**
> 触发：用户 2026-12-31 新方向评估需求——后续至少支持 Windows 与 Android 桌面 / 手机客户端；希望开箱即用、云同步 / 多端同步不强制、不能要求普通用户自建后端、也不强制注册账号（可匿名账号）；当前设计全在线，需要先评估设计冲突与可行路径。
> 用户后续反馈（2026-12-31）：**方案 C 先维持在线，不着急迁移本地优先 / 本地离线优先；先聊设计、不启动迁移或实现**，详见 §13。
> 口径：只基于当前仓库事实、现有设计与决策文档、代码只读盘点；外部框架能力（Tauri / Capacitor / Electron / 浏览器存储与通知）在 P0 spike 中按官方文档与目标版本复核。所有估算为业余时间粗估，不构成工期承诺。
> 关联：[规划规范](../../standards/planning.md) · [Backlog](../backlog.md) · [立项文件](../../design/00-charter.md) · [需求与验收](../../design/01-requirements.md) · [技术架构](../../design/02-architecture.md) · [决策记录](../../design/03-decisions.md) · [壳层评估](../../design/09-shell-evaluation.md) · [备份与恢复](../../design/13-backup-restore.md) · [2026-12-31 全轨道规划](2026-12-31-next-stage-planning.md) · [同步与移动审计](../../audits/2026-12-24-ui-c2-sync-mobile.md) · [离线拒绝审计](../../audits/2026-12-10-ui-offline-rejection.md)

## 1. 结论摘要

- **当前不是离线优先产品**：现在是 Nuxt 4 SSR + Nitro 服务端权威 + 服务端 SQLite / 文件存储 + better-auth 强制登录 + PWA 单客户端。离线仅覆盖“已登录且已同步过的用户”对列表 / 任务 / 标签的部分读取与任务 outbox；首次安装、登录、步骤、列表写、提醒、附件、搜索、日历、导出、共享、AI / MCP 都依赖服务端。
- **新方向与现有架构存在系统性冲突**，不是简单加一个壳层：服务端权威与薄客户端（ADR-001、架构 §1）、强制账号与全局登录守卫（ADR-003）、提醒必须服务端算（立项 §8 约束 1、ADR-005/006）、PWA 唯一客户端（ADR-004、壳层评估）、服务端 SQLite 单实例与后续 K6 多库计划、同步 / 权限 / 共享模型都要重新裁定。
- **评估推荐方向：方案 B「本地优先 + 可选云同步」**。默认使用本地档案与本地数据，无需注册账号、无需自建后端即可完成核心任务管理；用户显式开启云同步后才连接现有 Nitro 服务（自托管或未来托管）获得多端同步、共享、AI / MCP、服务端提醒等增强能力。纯本地方案 A 也能满足“开箱即用”，但会失去共享、AI / MCP 与跨设备同步；方案 C（维持在线 + 壳层包裹）改造成本最低，但不满足“不要求普通用户自建后端 / 开箱离线”。**用户 2026-12-31 后续反馈暂定先走方案 C（维持在线），本地优先先聊设计、不急于迁移，见 §13。**
- **Windows / Android 客户端形态不能只凭壳层决定**：当前 Nuxt SSR 与 Nitro / Node 原生依赖（`better-sqlite3`、`node:sqlite`、文件系统、TypeORM、web-push）不能直接跑在浏览器或普通 WebView。要么把前端改为静态 / SPA + 本地数据层，要么在桌面壳内嵌服务端 sidecar。PWA 复用最高但离线存储与后台能力受限；Tauri 2 可作为 Windows + Android 双端候选（需 P0 验证 Android 支持与插件成熟度）；Electron 仅适合 Windows 桌面（无 Android）；Capacitor 适合 Android（Windows 非官方一等）；若同时做 Windows 与 Android，需接受“一个 UI 代码 + 壳层适配 / 本地存储适配”的成本，而不是假设一套壳零成本覆盖。
- **账号模型**：建议默认“本地档案”（无邮箱、无密码、无服务端 `user` 行），云账号严格可选；匿名云账号若需要，必须作为独立设计（配额 / 滥用 / 清理 / 不可恢复），不能沿用当前 better-auth 仅邮箱密码的配置直接假设可用；本地档案首次绑定云账号时映射到稳定 `user_id`，避免重建用户或丢数据。
- **粗估工作量（业余口径，未含外部等待 / 商店审核 / 真机等待）**：方案 A 约 28–58 人日；方案 B 约 36–76 人日；方案 C 约 13–25 人日；方案 D（在线 / 离线两个产品）本地独立产品约 30–65 人日 + 在线产品持续维护，尚待 P0 验证（§20）。P0 架构与 spike 基础约 2–4 人日；方案 D 的 P0-D 可行性 spike 约 5.5–12 人日（含共享包 / UI / 平台 / 文件桥接 / 发布评估，§21，均待另行授权，不直接进入实现）。
- **补充方案 D（§20）**：用户提出不必强行统一，在线版与离线版可以是两种形态 / 两个产品；评估结论是技术上可行、可显著隔离在线与离线复杂度，但代码复用集中在纯逻辑包，UI 部分耦合（24 个组件中 15 个直接 fetch / auth 或使用 API 相关 composable，19 个 composable 中 10 个含 fetch），需要接受双产品维护、无自动同步（仅手动文件桥接）与品牌 / 体验区分；详见 §20 与对比表。**用户 2026-12-31 后续选择：保留 D 为未来首选候选，当前继续方案 C（在线）；P0-D 与实现均未授权，见 §21。**
- **本轮不实现**，仅产出评估与决策依据；本地提交文档，不改运行代码、依赖、配置、既有 ADR / 需求正文、`AGENTS.md`，不 push / 发布。

## 2. 新方向与现有架构冲突总览

| # | 主题 | 现有事实 / 约束 | 新方向诉求 | 冲突 / 影响 | 需要改动的载体 |
| --- | --- | --- | --- | --- | --- |
| C1 | 真相源与架构原则 | 架构 §1 原则 1「服务端权威」、原则 4「薄客户端」；ADR-001 服务端权威 + LWW | 本地优先、离线开箱即用、不要求普通用户自建后端 | 客户端需要成为本地唯一事实源；同步服务退为可选协调者，离线写不再只覆盖任务 | 新 ADR（取代 / 限定 ADR-001）、`02-architecture.md`、`01-requirements.md` |
| C2 | 账号与登录 | better-auth 邮箱 + 密码；路由全局守卫未登录跳 `/login`；业务接口约 108 个要求登录 / agent / 内部鉴权；无匿名 provider | 不强制注册账号，可匿名账号；无后端也可用 | `user.id` 是所有数据、共享、agent 的归属键；需要本地档案与可选云账号映射，或新增匿名云 principal | 新 ADR、需求账户模型、`server/utils/auth*`、`middleware/auth.global.ts` |
| C3 | 提醒计算 | 立项 §8 约束 1「提醒必须在服务端算」；ADR-005 外部 cron、ADR-006 fire claim；AGENTS §3 第 1 条 | 离线时仍能提醒（若产品承诺）或至少离线可用任务 | 纯本地模式没有服务端 cron 与 claim；本地通知受系统后台限制；需要决定本地提醒能力并修订 / 例外化硬规则 | 用户决定 + ADR；若本地提醒则改 `AGENTS.md`（需单独授权）与需求 |
| C4 | 数据库与部署 | 一期仅 SQLite 单实例（ADR-002）；服务端 `better-sqlite3` + `node:sqlite`；K6 已规划 PG / MySQL 兼容；客户端只有 Dexie 镜像 | 本地数据无需后端；云同步不强制；服务端仅可选 | 需区分“客户端本地库”和“可选服务端库”；K6 多库 / 多实例路线与本地优先优先级需重新评估；本地库要支持备份、加密与附件 | 新 ADR、K6 规划重评估、备份方案 |
| C5 | 客户端形态 | ADR-004「PWA 优先，不做原生」；壳层评估已延后；当前无 Tauri / Capacitor / Electron 依赖 | 至少支持 Windows 与 Android 桌面 / 手机客户端 | PWA 不是唯一形态；Nuxt SSR / Nitro 不能直接跑进 WebView；需要本地数据层或 sidecar | 新 ADR（修订 ADR-004）、壳层 / 打包方案 |
| C6 | 同步协议与离线写入 | 服务端 `change_log` seq、`client_ops` 幂等、LWW；SSE 单实例内存总线；Dexie outbox 仅 `entity: 'task'` | 离线优先、后续多端同步可选 | 离线写需要覆盖 lists / steps / tags / 设置 / 提醒等全部本地实体；需要本地脏标记 / 操作日志、冲突 UI 与账号绑定；当前 outbox 与 SSE 不够 | 同步协议扩展、数据模型、需求 FR-SYNC |
| C7 | 在线功能边界 | 搜索 / 日历 / 提醒 / 附件 / 导出 / 导入 / 共享 / AI / MCP 均走服务端 API；共享依赖真实账号与角色 | 无后端也能开箱即用核心任务管理 | 纯本地模式必然削减共享、AI / MCP、服务端提醒；可选云模式需在 UI 明示能力边界并按需启用 | 需求范围、UI 边界文案、功能降级策略 |
| C8 | 数据主权、备份与加密 | 服务端 `VACUUM INTO` / 目录备份；客户端 IndexedDB 明文；仅通知频道配置 AES-GCM；无客户端导出与端到端加密 | 本地数据要可备份、可迁移、设备丢失可控 | 本地库 / IndexedDB 的安全、备份、恢复、加密与浏览器清理策略需要新设计；不能沿用服务端备份脚本 | 备份 / 加密设计、验收标准 |
| C9 | OIDC、权限与限流 | ADR-003 二期 caomei-auth OIDC；`user.id` 必须稳定；共享角色 owner / editor / viewer；better-auth 限流 | 不强制登录；可选云同步登录 | 本地档案 + 可选云账号 + 二期 OIDC 的绑定关系要设计；匿名云账号需要配额 / 清理 / 滥用防护；本地模式无服务端权限校验 | 账号 ADR、权限边界说明 |
| C10 | 首次使用体验 | PWA 需要 HTTPS 安装；首次离线无 cached user 会被守卫送到 `/login`；登录页 `useFetch('/api/setup-status')` | 开箱即用；不能要求普通用户自建后端 | 首次启动必须不依赖登录与服务端；需要本地档案引导、离线可用核心功能与“仅本地 / 云同步”选择 | 首次启动流程、i18n、UI 验证 |

## 3. 当前架构对后端、登录、数据、同步与平台的依赖盘点

### 3.1 后端 / SSR / 接口

| 事实 | 证据 |
| --- | --- |
| Nuxt 4 SSR 默认模式；`.output/server` 为 Node Nitro 服务，页面与 API 同进程 | `nuxt.config.ts`、`:output/server/index.mjs`、`docs/design/02-architecture.md` §3–§4 |
| `server/api` 共 112 个处理器，另有 `server/routes/mcp.ts` 1 个 MCP 入口 | 只读统计 `find server/api -type f` / `find server/routes -type f` |
| 113 个处理器中 110 个要求登录 / agent token / 内部 cron 密钥（108 个命中 `requireUser` / `requireAgent` / `authenticateAgentToken` 等，2 个内部端点用 cron secret）；公开入口仅 `/api/auth/*`、`/api/health`、`/api/setup-status` | `server/utils/session.ts`、`server/utils/agent-auth.ts`、`server/utils/cron.ts`、`server/api/internal/*`、`server/routes/mcp.ts` |
| 前端 26 个文件共 125 处 `$fetch` / `useRequestFetch` / `useFetch` / `authClient` 符号引用（含调用、变量与类型引用）；大部分页面 / 组件直接请求 REST API | `pages/`、`components/`、`composables/`、`lib/auth-client.ts` |
| SSR / 客户端请求依赖 cookie 转发与同源服务：`useRequestFetch()` 在 SSR 转发 cookie；页面 setup 直接 `await` API（如 calendars、task detail、settings） | `composables/use-auth.ts`、`composables/use-tasks.ts`、`composables/use-lists.ts`、`pages/calendar.vue`、`pages/tasks/[id].vue` |
| 服务端依赖 Node 原生与文件系统：`better-sqlite3`、`node:sqlite`（better-auth）、TypeORM、`fs`、`web-push`、`push-all-in-one`；这些不能直接运行在浏览器 | `server/database/index.ts`、`server/utils/auth.ts`、`server/services/*`、`package.json` |
| 当前没有 Tauri / Capacitor / Electron / SQLite-WASM 直接依赖；架构明确「离线：Dexie + outbox，起步不引入 SQLite WASM」 | `package.json`、`docs/design/02-architecture.md` §3、§5.7 |

**影响**：当前客户端不能脱离 Nitro 独立运行。要把应用放进 Windows / Android 壳，只有两条技术路径：

1. **前端静态 / SPA 化 + 本地数据层**（UI 复用，服务端 API 调用替换为本地 repository / adapter；可选云同步时再走 HTTP API）；
2. **壳内嵌 Nitro / Node 服务 sidecar**（可复用现有服务端与 SQLite 代码，但体积、进程管理、安全更新与 Android 适配成本高，Android 上尤其受限）。

### 3.2 登录与账号

- 认证由 better-auth 管理，配置仅启用 `emailAndPassword`；`user` / `session` / `account` / `verification` 表由 better-auth 在启动期应用；`SESSION_SECRET` 至少 32 字符且为必填环境变量；`APP_URL` 默认 `http://localhost:3000`。
- 注册策略：`ALLOW_REGISTRATION` 默认 `false`；空库时首用户可注册，之后关闭；维护者 CLI 可创建 / 禁用 / 重置密码 / 清理用户。无 SMTP，无邮箱验证 / 找回密码（ADR-037）。
- 全局路由守卫：除 `/login`、`/register`、`/offline` 外，未登录一律跳登录页；`refreshSession()` 失败时从 `localStorage` 读取上次缓存的用户（仅能让已登录过的用户离线进入，不能首次离线注册 / 登录）。
- 所有业务实体以 `user.id` 为 `owner_id` 做隔离；共享成员、邀请、通知、agent token、偏好、审计都依赖真实用户行；server 端 `requireUser` 未登录返回 401。
- 没有匿名 / guest / 本地档案概念；better-auth 当前配置未启用 anonymous provider。匿名云账号是否可用需在 P0 验证，不能假定现有代码直接支持。

### 3.3 数据与存储

| 层 | 现状 | 离线 / 本地限制 |
| --- | --- | --- |
| 服务端 SQLite | 25 个 migration；17 个实体相关文件（含 `entities/index.ts`）；TypeORM + `better-sqlite3` WAL；better-auth 使用独立 `node:sqlite` 连接；数据库路径只接受 `sqlite://` | 所有业务写都经服务端；单实例假设；K6 已针对服务端多库兼容评估，不覆盖客户端本地库 |
| 文件存储 | `/data/attachments`、`avatars/`、`list-backgrounds/`、`artifacts/`；上传 / 下载走服务端 API | 客户端不保存附件 / 背景 / 头像本地文件；离线无法访问附件与上传 |
| 备份 / 恢复 | 服务端 `db:backup` 使用 `VACUUM INTO` + 目录 + manifest；恢复需停机与人工确认 | 客户端没有本地备份 / 恢复；浏览器数据清理 / IndexedDB 栏位不受服务端备份保护 |
| 客户端镜像 | Dexie 数据库 `caomei-todo` 版本 1：`lists` / `tasks` / `tags` / `outbox` / `meta`；`readLocal*` 只读回退 | 没有 `steps` 独立表、提醒 / 偏好 / 共享 / 附件 / 搜索索引；仅缓存当前用户可见数据；无客户端加密；无 `navigator.storage.persist()` 请求 |
| 导出 / 导入 | JSON / Markdown / ICS 导出与导入均经服务端 API；Markdown 镜像由服务端生成 | 本地模式没有独立导出 / 导入可用；离线不能导出当前本地数据 |

### 3.4 同步与离线

- 服务端：`change_log`（seq、entity、entity_id、list_id、op、actor、payload）记录变更；`client_ops` 用 `op_id` 幂等；`/api/sync/pull` 按 cursor 拉取，`/api/sync/push` 逐条应用，`/api/sync/snapshot` 全量拉取，`/api/sync/stream` SSE 单实例内存总线；`change_log` 保留 90 天，cursor 过期 / 裁剪返回 410 → 客户端 snapshot；冲突判定基于任务 `version` + LWW。
- 客户端：`use-offline-sync.ts` 的 outbox 类型仅 `entity: 'task'`，只有任务 create / update / delete 入队；同实体连续操作按规则合并、抵消（create+delete）或替换条目；每批最多 100 条；24 小时未成功进入待处理面板；被拒后拉快照回滚；冲突箱可重试 / 丢弃；SSE 断开后 1.5 秒重连、不可用时 3 秒轮询。
- 页面可用性：离线回退仅在读列表 / 智能清单 / 任务详情出现；列表 / 标签 / 分组写、批量、拖拽排序、步骤增删改、提醒、附件、搜索、日历、设置保存、回收站、导入导出、共享、AI / MCP 均未走离线队列。
- PWA：`@vite-pwa/nuxt` + Workbox `generateSW`；导航 `NetworkFirst`（3 秒超时，fallback `/offline`）；API 请求不缓存；离线页 `pages/offline.vue` 仅为静态回退；Web Push 使用独立 `/push/` scope worker（ADR-023）；需要 HTTPS / 安全上下文；离线 E2E 必须先在线登录并预缓存。

**离线能力矩阵（已登录且已同步过）**：

| 能力 | 离线现状 | 说明 / 证据 |
| --- | --- | --- |
| 列表 / 任务 / 标签读取 | 部分 | `use-lists` / `use-tasks` / `use-smart-lists` 失败时回退 `lib/offline-read.ts`；`use-tags` 失败保留旧数据 |
| 任务创建 / 更新 / 删除 | 有限支持 | 仅 `queueTaskCreate` / `queueTaskUpdate` / `queueTaskDelete`；仅 `task` 实体 |
| 智能清单与计数 | 部分 | `readLocalSmartCounts` / `readLocalSmartTasks` 基于 Dexie 镜像重算 |
| 步骤增删改 | 否 | `useTaskDetail.addStep` / `updateStep` / `removeStep` 直接请求 API |
| 列表 / 分组 / 标签写 | 否 | `use-lists` / `use-tags` 写操作直接请求 API |
| 批量 / 拖拽排序 | 否 | `use-tasks` 明确离线抛错「离线时暂不支持批量操作 / 拖拽排序」 |
| 搜索 / 日历 | 否 | `/api/search`、`/api/calendar`；无本地回退 |
| 提醒 / 推送 / 通道 | 否 | 服务端 cron + materialize + claim + Web Push / 外部通道；离线无本地通知 |
| 附件 / 背景 / 头像 | 否 | `task-attachments.vue`、`list-background-dialog.vue`、profile 直接请求 API / blob |
| 设置偏好 | 仅默认值 | `use-preferences` 请求失败保持默认，不持久化本地修改 |
| 共享 / 成员 / 邀请 / 审计 | 否 | 全部服务端 API 与真实用户权限 |
| AI / MCP | 否 | 服务端 agent / AI / MCP；`packages/mcp-server` 只通过 REST 访问后端 |
| 导入 / 导出 / 回收站 | 否 | `/api/export/*`、`/api/import/*`、`/api/trash` |
| 首次安装 / 登录 / 注册 | 否 | 必须在线；`middleware/auth.global.ts` + `/api/setup-status` |
| 本地备份 / 加密 | 否 | 无客户端导出 / 备份；IndexedDB 明文 |

### 3.5 平台与客户端现状

- 当前唯一客户端是 Nuxt 4 PWA；manifest `display: standalone`，支持 Windows Edge / Chrome 与 Android Chrome 浏览器 / 主屏安装；发布为 Docker 服务端（镜像 + compose + 外部 cron），没有桌面 / Android 安装包构建流水线。
- 壳层评估（`docs/design/09-shell-evaluation.md`，2026-12-07）结论是“本轮不实现壳层”，并给出 Tauri 2 首次接入约 8–12 人日、Capacitor 约 10–15 人日的旧估算；触发条件包含托盘常驻、浏览器退出后仍准时提醒、上架移动商店或 PWA 无法修复的阻塞。该评估未覆盖“本地优先 / 无需后端 / 不强制账号”的新方向。
- `@vite-pwa/nuxt` 预缓存 JS/CSS/HTML/图片；导航 NetworkFirst + `/offline` 回退；`plugins/pwa.client.ts` 注册 `/sw.js`；`public/offline.html` 与 `pages/offline.vue` 都是静态回退，不提供离线数据读写。
- 现有 `tests/e2e/offline.spec.ts` 只验证 Chromium 下“先在线准备并预缓存 → 离线重载 → 离线改任务 → 恢复网络同步”的单场景；真机（Windows / Android 壳、系统通知、存储配额）未验证。

## 4. 离线模式方案评估

### 4.1 本地存储选型

| 方案 | 复用 / 移植成本 | 可靠性与备份 | 加密 | 平台适配 | 主要风险 | 建议 |
| --- | --- | --- | --- | --- | --- | --- |
| 继续 IndexedDB（Dexie）作为唯一本地库 | 最低；现有 Dexie 模型、离线读与 outbox 可扩展 | 浏览器配额与清理策略不受应用完全控制；备份需 JSON 导出 / 导入；附件需额外 Blob 存储 | WebCrypto 可做应用层加密，但密钥管理与加密查询复杂 | PWA / Tauri / Capacitor WebView 都支持；数据绑定 WebView profile | 浏览器 / WebView 数据被清、跨设备迁移难、无 SQL 查询 / 事务能力边界；不适合作为唯一长期数据主权载体 | 可作为 PWA / 过渡方案；正式本地核心优先 native SQLite |
| 原生 SQLite（壳内 `rusqlite` / Tauri SQL 插件 / Capacitor SQLite） | 中高；可复用 SQL 思路与部分 schema，但需单独本地数据层、迁移与 repository | 单文件、成熟备份 / integrity_check / `VACUUM INTO`；可导出 / 恢复 | 可选 SQLCipher 或应用层字段加密；密钥可放 OS keychain | Windows / Android 原生支持 | 需为客户端维护一套 schema / migration；壳与 Web 两套实现可能分裂；WebView/PWA 仍需要 Dexie 回退 | 推荐在 shell 中使用；定义统一 local repository 接口，PWA 侧保留 Dexie 适配 |
| 本地 SQLite WASM + OPFS | 中；浏览器内可运行 SQLite | 持久化依赖 OPFS / IndexedDB，浏览器清理与配额仍需处理；备份为文件导出 | 可用 WebCrypto，但同步 / 性能开销需测 | Chromium 较成熟；Windows/Android WebView 差异需验证 | 现有架构明确“起步不引入 SQLite WASM”；包体、启动与兼容性成本；不能直接复用 Node `better-sqlite3` | 作为不引入原生壳时的备选；先做 spike 评估 |
| 本地 JSON / 文件 | 看似低，实际需自建索引、事务、并发与冲突 | 手动导出容易但列表大时性能与损坏风险高 | 依赖文件系统 / OS | 各平台文件权限不同 | 无法承载任务查询、同步与多端冲突；容易损坏 | 不作为主数据库；只作为导出 / 备份格式 |

### 4.2 离线功能边界建议

| 能力 | 本地优先（方案 A / B） | 仅可选云 / 在线（B 的云能力 / 方案 C） | 说明 |
| --- | --- | --- | --- |
| 本地档案与本地数据目录 | 必需 | — | 首次启动不登录即可使用；可创建多个本地档案的后续扩展先不做 |
| 列表 / 分组 / 任务 / 步骤 / 标签 / 智能清单 / 搜索 | 必需（本地 CRUD + 搜索索引） | — | 对应现有 `shared/` 类型、`shared/validation/`、`shared/utils/` 与页面 |
| 重复规则 / occurrence 完成 / 我的一天 | 必需 | — | `shared/recurrence` 已是纯函数，可直接复用；需核对 occurrence 推进与本地时间 |
| 快速添加自然语言解析 / 日历视图 / ICS / JSON 导出导入 | 必需 | — | `shared/quick-add`、`shared/ics`、`shared/calendar` 已有可复用纯逻辑；需把导出器从 server service 解耦 |
| 回收站 / 软删除 / 偏好 / 主题 / 快捷键 | 必需 | — | 偏好存本地；`user_preferences` 仅云同步时扩展 |
| 提醒 | 本地提醒（best-effort）或仅在线 | 服务端精确提醒 / Web Push / 外部通道 | 若承诺离线提醒必须修订“提醒必须服务端算”红线；Android 精确闹钟、Windows 后台与通知权限需平台验证，不承诺 ±60 秒 |
| 附件 / 背景 / 头像 | 本地文件（建议） | 云同步附件 | 现有服务端路径与 API 需改为本地 blob / 文件路径适配；大文件同步需单独策略 |
| 本地备份 / 恢复 / 加密 | 必需 | — | native SQLite 使用安全备份 / checkpoint 或 `VACUUM INTO`；PWA 提供 JSON 全量导出；加密为可选项但需明确威胁模型 |
| 多端同步 | 可选 | 启用云同步后 | 本地修改需脏标记 / 操作日志；云协调器可沿用 LWW 但要覆盖全部本地实体 |
| 账号 / 登录 / OIDC | 本地档案默认 | 可选云账号登录 / OIDC | 本地使用不需服务端；云能力按需登录 |
| 共享列表 / 成员 / 邀请 / 权限 | 不可用（需云账号） | 需要 | UI 离线 / 本地模式明示；共享列表成员需真实云账号 |
| 推送 / 外部通知通道 | 不可用 | 需要 | 依赖服务端 cron、VAPID、通道凭据与 HTTPS |
| AI / MCP | 不可用（除非未来本地模型 / 本地 MCP） | 需要 | 现有 K5-A / K5-B 依赖服务端或外部宿主；本地模式不默认承诺 |
| 服务端数据库 / 多实例 / K6 | 不适用 | 云同步 / 托管服务需要 | 单用户本地模式不需要 PG / MySQL；若做共享托管云仍需服务端数据库与 K6 评估 |

### 4.3 数据模型与多端同步冲突

- **可复用基础**：UUIDv7 / 间隙排序（ADR-017）、UTC ISO 文本 + IANA 时区（ADR-013）、`shared/types` / `shared/validation`、`shared/recurrence`、`shared/ics/parse.ts`、`shared/quick-add`、`shared/utils`、Dexie 现有 outbox 幂等思路、现有 `useOfflineSync` 冲突 / 拒绝面板交互。
- **需要重新设计的部分**：
  1. **本地 schema 与事务**：当前客户端只有 `lists` / `tasks` / `tags` / `outbox` / `meta`，没有步骤、提醒、偏好、附件、共享与操作日志的完整本地模型；需要定义本地表 / 对象、索引与迁移版本（若用原生 SQLite）。Id 生成需与 UUIDv7 统一，避免 `crypto.randomUUID()` 与服务端 UUIDv7 混用。
  2. **离线写范围**：当前 outbox 类型固定 `entity: 'task'`，写路径只覆盖任务；需扩展到列表、分组、步骤、标签、提醒（若本地）、偏好等本地实体；不同实体冲突策略与依赖（如列表删除级联任务、步骤顺序）需要本地事务。
  3. **同步协议**：当前以服务端 `change_log.seq` 为主、客户端 `baseVersion` 做任务 LWW；本地优先后，本地先写且可能带离线 ID / 多端冲突。若保留 LWW（ADR-001），建议同步启用时仍由服务端协调 / 排序、客户端提交全量操作日志并在冲突箱保留本地副本；不要在没有 CRDT 设计的情况下声称字段级合并。跨设备离线同时修改同一记录仍可能丢字段，需要 UI 提示与冲突恢复；如要字段级合并，应单独立项评估 CRDT / 字段合并，不能默认。
  4. **账号与 owner 映射**：当前所有数据以 `user.id` 做 `owner_id` / `list_members.principal_id` / agent owner；本地档案 id 与云账号 `user.id` 必须明确绑定过程（首次同步 / 登录时创建或映射），且遵守 ADR-003 `user_id` 稳定要求；本地档案未登录时不能写入服务端共享数据。
  5. **SSE / 多端近实时**：当前 SSE 单实例内存总线，开启云同步后仍可保留；本地优先模式下无服务端时没有多端实时，启用云同步才有；轮询 / SSE 单实例限制不影响纯本地，但云端多实例需原有 K6 / B23 约束。
  6. **附件 / 二进制**：当前附件仅在服务端 `ATTACHMENTS_DIR`；本地模式需本地文件存储与相对路径、备份与可选同步；二进制大文件同步禁止进入基础 JSON outbox，应独立队列 / 对象存储策略。
  7. **提醒物化与 claim**：当前 `reminders` / `reminder_fires` / `tick` / `claim` 全在服务端（ADR-005/006）；若本地提醒，需要共享写操作调度与去重模型；否则离线仅保存提醒规则，联网后服务端物化，明确告知用户。
- **离线队列冲突 UI 复用**：现有 `layouts/default.vue` 的同步状态、冲突箱、被拒队列横幅、24h 待处理面板可复用，但需改为“本地模式 / 云同步模式”双状态，并补充本地档案与首次使用流程。

### 4.4 加密与备份

| 项 | 现状 | 本地优先需要的新设计 | 风险 / 建议 |
| --- | --- | --- | --- |
| 静态数据 | IndexedDB 明文；服务端 SQLite 文件在 `/data` | 本地存储可选加密（OS keychain / 口令派生密钥 / SQLCipher 或字段级加密）；明确加密范围（DB、附件、备份） | 丢失设备 / 共享系统账户风险；PWA 无法可靠使用硬件密钥；WebCrypto 密钥管理复杂；加密后搜索 / 同步需权衡 |
| 备份 / 恢复 | 服务端 `VACUUM INTO` + 附件 / 背景 / 头像 / artifacts 目录 + manifest；恢复需停机确认 | native SQLite 使用安全快照（`VACUUM INTO` / 备份 API）与本地文件目录；PWA 提供 JSON 全量导出 / 导入（带 schema 版本）；必要时自动本地备份轮换与恢复前校验 | 禁止裸拷 WAL 数据库；备份文件权限 / 位置可见；浏览器 IndexedDB 可能被清理，需提示导出；本地备份不能冒充跨设备 / 云备份 |
| 导出 / 迁移 | 服务端 JSON / Markdown / ICS；M11 备份含目录 | 无后端模式必须有本地导出 JSON / Markdown / ICS；支持从当前服务端 JSON 导出导入本地、从本地导入现有服务端（冲突策略） | 与现有 `shared/validation/export.ts` / `shared/ics` 复用；数据迁移需 schema 版本与幂等 |
| 云同步加密边界 | 服务端需要明文数据以支持搜索、共享、AI 快照与提醒；频道配置加密 | 可选云同步默认服务端可见明文（与现架构一致）；若要端到端加密，需单独设计并牺牲服务端搜索 / 共享 / AI 能力 | 不得宣称“加密”却仍向服务端发送明文；隐私说明必须与实现一致 |

### 4.5 首次启动与离线体验

- 首次安装无需登录 / 服务端：本地档案创建（昵称可选）→ 默认示例列表或空白 → 本地核心功能可用；顶部 / 状态区提示“数据仅保存在本机”，引导导出 / 备份。
- 提供“仅本地使用”与“启用云同步（登录 / 绑定账号）”两条路径；启用云同步前显示将上传的数据范围、冲突规则、服务端能力（共享 / AI / 提醒）与隐私说明。
- 本地模式隐藏或禁用共享、AI / MCP、推送 / 外部通道与在线提醒等入口，并提供解释文案；导入当前服务端 JSON 或 ICS 数据作为迁移入口。
- 本地存储状态：配额 / 持久化请求（若浏览器方案）、上次同步 / 备份时间、导入导出入口、清除本地数据（需二次确认与恢复边界）。

## 5. Windows / Android 客户端方案评估

### 5.1 候选技术对比

| 方案 | Windows | Android | 复用现有 UI / 代码 | 本地数据 / 系统能力 | 发布 / 分发 | 主要成本与风险 | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **PWA（当前）** | 浏览器 / 安装为桌面应用 | Chrome 浏览器 / 主屏安装 | 最高（现有 Nuxt PWA 直接复用） | Service Worker + IndexedDB；通知受浏览器 / 系统限制；无原生文件 / 托盘 / 商店包 | 无需商店；HTTPS 部署 | 无桌面 / 移动安装包；后台提醒与首次离线限制；依赖浏览器 | 作为 Web / 过渡入口保留；单靠 PWA 不满足面向普通用户的本地优先 / 桌面手机客户端目标 |
| **Tauri 2** | 原生 MSI / NSIS 安装包，可托盘 / 自动更新 | Tauri 2 支持移动端（需 Android 工具链与插件验证） | 较高：可加载静态 / SPA 前端，复用 Vue / caomei-ui / shared；不能直接复用 Nitro 服务端 | 原生 SQLite / 文件 / 通知 / 托盘 / updater 插件；WebView2（Windows）与 Android WebView 差异 | 自建签名 / 更新通道；Android APK / AAB 或商店 | Rust 工具链、签名密钥、更新回滚、WebView 回归、Android 插件成熟度需 spike；旧评估桌面约 8–12 人日，不含本地数据层改造 | Windows + Android 双端的优先候选；P0 必须先验证 Android 支持与插件 |
| **Electron** | 最强桌面复用：可内嵌 Node / 现有 Nitro sidecar + better-sqlite3 | **不适用**（无官方 Android 支持） | 最高（可直接打包 Node 服务端与现有 SQLite 代码） | 完整 Node / 文件 / SQLite / 系统通知 / 更新 | Windows 安装包 / 自动更新；无 Android | Chromium + Node 体积与内存大、更新与安全面大；不能单独满足 Android；需另做 Android 方案 | 仅适合 Windows 优先且希望最大复用 Nitro 的备选；不推荐作为双端唯一方案 |
| **Capacitor** | 非官方一等（需额外插件 / 社区方案） | Android / iOS 官方支持；WebView + 原生插件 | 中高：复用静态前端 UI；Nitro API 需替换成本地数据层或远程可选后端 | 官方插件生态（SQLite、通知、文件、分享等；具体版本需核验）；Android 后台与精确闹钟受系统限制 | Android 商店 / APK；iOS 非本需求 | 需静态化 / SPA、本地存储适配；Android 商店审核 / 签名 / 插件维护；Windows 不适合作为主目标 | Android 优先时比 Tauri 更成熟稳妥的候选；若 Tauri Android 验证失败可退回 Capacitor Android + Tauri Windows（双壳成本） |
| **Tauri（Windows）+ Capacitor（Android）** | 原生 Windows | 官方 Android | 复用同一 UI 静态构建，但两套壳 / 构建链 | 两边本地 SQLite 适配抽象 | 分别签名发布 | 两套 CI / 发布维护；但比强行用一个不成熟方案风险低 | 风险保守备选；需用户接受双壳维护 |

> 结论：**PWA 保留为 Web 入口与过渡；壳层优先级在 P0 通过 spike 验证后确定**。若 Tauri 2 的 Windows + Android 目标、SQLite / 通知插件与构建链验证通过，优先单壳 Tauri；若 Android 风险高，选 Capacitor Android + Tauri Windows 或先做 Android PWA / Capacitor 单端。Electron 仅在“先交付 Windows、最大化复用 Nitro 服务端”时考虑。以上外部框架能力以 P0 用官方文档与最小原型核实为准。

### 5.2 Nuxt / 现有代码复用边界

| 可复用 | 需改造 / 不可直接复用 |
| --- | --- |
| Vue 页面 / 组件 / caomei-ui / 样式 / i18n / 路由布局 | Nuxt SSR 页面 setup 中的 `useRequestFetch`、`useFetch` 服务端调用；需静态 / SPA 模式与客户端数据适配 |
| `shared/types`、`shared/validation`、`shared/recurrence`、`shared/ics`、`shared/quick-add`、`shared/calendar`、`shared/utils` | `server/api` 112 个处理器、Nitro 插件、better-auth 会话、TypeORM 服务、`server/services/*` 的文件 / SQLite 访问；不能直接作为浏览器代码 |
| Dexie 离线表 / 冲突面板 / 本地读逻辑（可演进为通用本地 repository） | `useOfflineSync` 仅任务 outbox、SSE / snapshot 与 `user_id` 会话强耦合；需抽象 storage / auth / sync 三接口 |
| PWA manifest / 图标 / 安装提示 / 现有视觉基线与 E2E 测试经验 | Service Worker 的离线回退只覆盖壳；本地优先需要真正离线数据，静态部署不能继续假设 Nitro SSR |
| 备份设计原则（`VACUUM INTO`、manifest、权限、拒绝覆盖） | 服务端备份脚本与路径 `/data` 不能直接在客户端用；本地备份与同步需独立实现 |

### 5.3 发布与维护

- Windows：签名证书、安装包 / MSI、自动更新签名与回滚；现有 Docker 发布流水线不覆盖桌面安装包与 shell CI。
- Android：Keystore、APK / AAB、应用商店审核或侧载；系统后台 / 通知权限 / 精确闹钟策略；需真机验证（与 B03 / K4 的 Android 真机资源依赖相关）。
- PWA：现有 HTTPS 部署可继续作为 Web 入口，无需商店；但本地优先的新 UI 必须在离线 / 无后端首启下验证。
- 跨平台 WebView 差异：caomei-ui 视觉基线目前只覆盖 Chromium 真实浏览器；桌面 WebView2 / Android WebView 版本差异需要新增壳端视觉与交互回归。

## 6. 账号模型评估

### 6.1 现状约束

- 当前只有“邮箱 + 密码”better-auth 本地账号；首用户注册或 CLI 创建，公开注册默认关闭；没有匿名 / guest / 本地 profile 概念；SMTP 未接入，无法自助找回密码。
- 所有 API 通过 `requireUser` / agent token / cron secret 鉴权；租户隔离以 `user.id` 为 owner；共享 / 成员 / 邀请 / 指派 / agent / 偏好 / 审计都依赖用户表；`user_id` 必须稳定（ADR-003）。
- 全局路由守卫生效于所有业务页；`useAuth.refreshSession` 失败时回退 localStorage 缓存用户，只解决“已登录用户离线访问”，不解决“未注册用户离线首次使用”。

### 6.2 选项对比

| 模型 | 是否需要服务端 | 首次使用 | 多端同步 / 共享 | 风险 / 成本 | 建议 |
| --- | --- | --- | --- | --- | --- |
| **M1 本地档案（无云账号）** | 否 | 直接创建本地昵称 / 档案即可 | 仅本机；手动导出 / 导入；不支持共享 / AI / MCP | 无服务端账号与滥用问题；需本地 ownerId、备份 / 迁移、设备丢失处理；无跨设备自动同步 | **推荐作为默认基线**（方案 A / B 的本地模式） |
| **M2 可选云账号（本地档案默认，登录后绑定）** | 可选 | 默认本地；用户选择启用云同步时登录 / 创建云账号 | 多端同步、共享、AI / MCP、服务端提醒可用 | 本地档案 ↔ 云 `user.id` 绑定 / 合并策略；登出不能删本地数据；OIDC 后续可叠加 | **推荐方案 B 采用** |
| **M3 匿名 / 游客云账号** | 是 | 服务端自动创建匿名 principal（或设备凭证） | 可云同步，但无邮箱 / 密码恢复；升级正式账号需迁移 | better-auth 当前未配置 anonymous provider，需验证或自定义实现；滥用 / 配额 / 清理 / 垃圾数据 / 跨设备找回困难；不能替代本地模式 | 仅当“必须有云同步但绝不填邮箱”时单独立项；不推荐作为唯一账号方案 |
| **M4 强制真实账号（现状）** | 是 | 必须先注册 / 登录 | 现有共享 / 权限 / AI 完整 | 与新方向“不强制注册、开箱即用”直接冲突 | 保留为可选云服务模式，不强制本地用户使用 |

### 6.3 本地档案与可选云账号的可行设计

1. **身份分层**：`LocalProfile`（本机 UUIDv7、昵称、可选头像、本地设置）与 `ServerUser`（better-auth `user.id`）分离；本地数据以 `localProfileId` 为 owner；启用云同步时生成 / 建立对应关系，首次绑定需显示“本地数据将合并 / 上传到云账号”并确认，避免重复创建用户或改 `user.id`（遵守 ADR-003）。
2. **不强制登录**：全局路由守卫改为“本地模式放行 / 仅云能力要求云会话”；登录页变为可选的“连接云同步 / 账号”，不再是启动必经页；离线首启不请求 `/api/setup-status`、`/api/auth/get-session`。
3. **可选登录方式**：一期云同步优先复用现有 better-auth 邮箱密码与 CLI 账号；更早提供“绑定现有自托管服务器”入口（用户输入服务器地址、登录 / 匿名不支持时至少本地模式可用）；二期 OIDC（caomei-auth）按 ADR-003 绑定，不影响本地档案 ID。
4. **匿名云账号可行性**：需在 P0 验证 better-auth 是否可用 anonymous 插件或自定义 guest 身份；若实现，必须设计配额、数据过期 / 清理、滥用防护、设备丢失与升级路径，且不能把匿名账号当作本地档案的替代；当前代码未启用，评估阶段不假定可行。
5. **权限 / 限流 / 共享冲突**：本地模式没有服务端权限校验（单人本机），共享 / 成员 / 角色 / agent scope 仅云模式可用；云模式继续使用现有 owner / editor / viewer、agent token、rateLimit 与审计；匿名云账号需要额外的配额与反滥用限制；K7 的注册 / SMTP / 管理端问题在纯本地模式不再阻塞，在可选云 / 托管服务仍按 [2026-12-31 规划草案](2026-12-31-next-stage-planning.md) §6 评估。

## 7. 组合方案对比

| 方案 | 数据 / 账号 | 后端依赖 | 离线范围 | Windows / Android 形态 | 保留共享 / AI / MCP / 服务端提醒 | 改造量 / 风险 | 建议 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **A 纯本地离线优先** | 本地档案 + 本地 SQLite / IndexedDB；无云账号 | 无 | 核心任务管理全本地（含本地提醒若获准） | PWA / Tauri（Windows+Android）或 Capacitor Android | 全部不可用（共享、AI / MCP、服务端提醒、Web Push）；仅本地导出 / 备份 | 中高；需要本地数据层、全实体写、本地提醒、备份 / 加密、客户端壳；约 28–58 人日 | 满足“开箱即用 / 无后端 / 不强制账号”，但产品能力大幅缩减；可作方案 B 的第一阶段 |
| **B 本地优先 + 可选云同步（推荐）** | 默认本地档案；用户可选登录云账号并绑定；本地数据不强制上云 | 可选；普通用户无需自建后端 | 本地核心完整离线；云同步可选 | PWA + 壳层（Windows / Android）；云模式继续使用现有 Web / API | 云模式下保留共享 / AI / MCP / 服务端推送提醒；本地模式明确降级 | 最高；本地数据层 + 同步协议扩展 + 账号绑定 + 壳层 + 云服务兼容；约 36–76 人日 | **推荐方向**；先做 P0 决策与本地核心，云同步与壳层分阶段；保留现有 Nitro 后端作为可选云服务 |
| **C 维持在线 + 桌面 / Android 壳（现状 + 壳）** | 现有 better-auth 账号；可后续加自动登录 / 记住账号 | 必须（自托管或托管服务端） | 现有 Dexie 离线任务队列 + 少量增强 | Tauri / Electron / Capacitor 包裹 PWA；或继续 PWA | 全部保留（依赖服务端） | 最低；主要壳层与少量离线增强；约 13–25 人日 | 仅适合接受“需要服务端 / 可自托管或后续提供托管”的现有路线；不满足“普通用户不自建后端 / 开箱即用”的完整诉求 |
| **D 在线 / 离线拆分为两种形态或独立产品（§20）** | 在线产品保持 better-auth 账号与云端数据；离线产品独立本地档案与本地数据；两者不共享账号、不自动同步 | 在线产品必须后端；离线产品无后端 | 离线产品为完整本地核心（按 §14–§18 边界）；在线产品保留现有 Dexie 离线；仅手动文件导出 / 导入桥接 | 在线 PWA 不变；离线独立应用（Tauri / Capacitor 等，按 §18 选型） | 在线产品保留共享 / AI / MCP / 服务端提醒 / 推送；离线产品仅本地核心，不含上述云能力 | 中高；两产品独立代码 / 发布，共享纯逻辑包、UI 部分抽取 / 复制、数据模型独立、需双产品维护；本地独立产品约 30–65 人日 + 在线维护（粗估待 P0） | 技术可行且不侵入当前在线方案 C；适合接受两个产品、无自动同步、手动导出 / 导入的用户；详见 §20 |

### 7.1 方案 A 细节

- 优点：数据完全在本机、隐私与数据主权最强、无需运维服务器 / 账号 / SMTP、可完全离线；实现后体积与部署最简；与“数据自己拥有”的立项价值一致。
- 缺点：没有跨设备同步、共享列表、AI / MCP、Web Push / 外部通道；本地提醒受平台后台限制；本地账号忘记密码 / 设备丢失只能靠本地备份；本地加密 / 备份要用户主动管理。
- 适用：单人、本地为主、不需要协作与云端 AI 的用户；也适合作为方案 B 的“默认无云体验”。

### 7.2 方案 B 细节（推荐）

- 默认完全本地可用；用户可以在设置中“连接云同步”，选择连接现有自托管服务器或未来托管服务；本地档案首次绑定云账号时上传 / 合并本地数据，之后本地与云端按 LWW / 操作日志同步；可选关闭同步并继续本地使用。
- 保留现有服务端作为**可选云能力层**：共享列表、成员权限、AI / MCP、服务端 cron 提醒、Web Push、外部通道、管理维护 CLI；本地模式通过能力开关隐藏 / 禁用；共享列表必须云账号，本地档案不可直接加入共享。
- 关键风险：两套数据路径（本地 / 云）状态一致性与冲突；本地 schema 与 server schema 漂移；账号绑定 / 迁移 / 登出 / 删除的边界；附件与提醒的本地 / 云端重复；需要明确“纯本地”与“已连接云同步”状态并做 UI / E2E 验证；安全面扩大（本地明文 / 可选加密、外壳更新、云端鉴权）。
- 适用：满足用户新方向的完整目标，且保留现有项目投入（服务端 / 共享 / AI / 迁移工具）；推荐作为主方向，分阶段交付，先本地核心再云同步与壳层。

### 7.3 方案 C 细节

- 保留现有 online-first / 服务端权威架构；只增加桌面 / Android 客户端壳与现有离线增强（扩大 Dexie 离线写、可能内嵌 sidecar 的 Electron/Tauri 桌面版），服务端仍必需。
- 优点：最快复用现有 112 个 API、服务端 SQLite / 备份 / 提醒 / 共享 / AI / MCP；改动集中在壳与打包；不破坏现有质量门与 M0–M11 成果。
- 缺点：不解决“普通用户不能自建后端 / 首次无账号不可用 / 开箱离线”；手机与 Windows 端仍需用户部署或依赖托管服务；`localStorage` 缓存 / Dexie 仍只是缓存，不是数据主权。
- 仅当用户接受“提供托管服务或继续自托管，先要客户端包”时选择；可作为过渡，不作为新方向最终解。
- 粗估拆分：P0 部分 1–2 + 旧壳层基线 8–15（沿 [壳层评估](../../design/09-shell-evaluation.md) 的 Tauri / Capacitor 量级）+ 现有离线增强 4–8 ≈ 13–25 人日。

### 7.4 方案 D 细节（补充）

- 用户补充「在线 / 离线未必要统一为一个产品」：将服务端在线版与离线本地版视为**两种形态 / 两个可独立使用的产品**；在线版保持当前方案 C 全部能力，离线版作为独立本地应用交付，两者不要求共享账号、数据或实时同步，仅通过显式文件导出 / 导入交换数据。
- 详细对比（代码复用、数据模型、迁移、维护成本、体验、发布）、P0 架构与平台可行性评估、待确认问题见 §20。

## 8. 分阶段建议与粗估

> 估算为业余时间粗估，包含实现、常规测试与文档，不含外部等待、学习 / 评审缓冲、商店审核、真机采购、外部服务费用与返工；不构成工期承诺。现有壳层评估的 8–12 / 10–15 人日只覆盖旧“包壳”基线，不包含本地数据层与账号 / 同步改造。

| 阶段 | 内容 | 估算（人日） | 退出门槛 / 交付 |
| --- | --- | --- | --- |
| P0 决策与 spike | 用户拍板 D1–D8（含目标设备 / 外部条件）；写新 ADR（本地优先 / 账号 / 壳 / 离线提醒 / 备份）；平台 spike（Tauri 2 Windows+Android 或 Capacitor Android + 静态 Nuxt SPA + 本地 SQLite / 通知 / 文件）；验证 better-auth 匿名 / 可选登录可行性与浏览器存储限制；确认与 K5 / K6 / K7 / K4 的排期关系 | 2–4 | 决策记录、ADR 草案、可复现 spike 证据；不进入正式实现前完成 |
| P1 本地核心与数据层 | 本地档案；本地 repository / storage 抽象（native SQLite 或 Dexie）；本地列表 / 分组 / 任务 / 步骤 / 标签 / 智能清单 / 搜索 / 回收站 / 偏好；复用 `shared` recurrence / quick-add / calendar / ICS；本地 JSON / ICS 导入导出；首次启动离线引导与能力边界 UI | 10–20 | 无后端、无账号可完成核心闭环；P0 确认的本地持久化；本地数据导出 / 恢复草案；真实浏览器 / 壳端最小验证 |
| P2 本地写、冲突、备份与加密 | 全本地实体 outbox / dirty tracking / 本地事务；离线冲突与恢复 UI；可选云同步协议扩展（全实体、本地档案绑定、幂等）；本地备份 / 恢复（安全快照、导入导出、拒绝覆盖）；可选加密（OS keychain / 口令派生）；附件本地存储（按范围） | 8–16 | 离线全核心 CRUD 不丢不重；备份可恢复；冲突不静默覆盖；加密 / 备份威胁模型与验收通过 |
| P3 客户端壳与系统集成 | Tauri / Capacitor / PWA 最终选型与打包；Windows 安装包 + 签名 / 自动更新；Android APK / AAB + 签名 / 侧载或商店；本地 SQLite / 通知 / 文件插件；壳端视觉 / 交互回归；CI 构建矩阵 | 8–18 | Windows / Android 可安装运行；本地优先核心在真机 / 目标 WebView 验证；本地通知（若决定支持）边界验证；不伪造真机结果 |
| P4 可选云同步与服务端能力 | 可选云账号登录 / 本地档案绑定；本地 ↔ 云双向同步；共享 / 成员权限 / AI / MCP / 服务端提醒 / Web Push 在云模式的接入与 UI 能力开关；从现有服务端导出导入迁移；托管 / 自托管边界与 K7 注册 / 管理关系复核 | 8–18 | 默认本地仍可独立使用；开启云同步后现有核心服务端能力可用；冲突 / 登出 / 删除 / 迁移 / 安全审计通过 |

| 方案 | 包含阶段 | 粗估合计（人日） | 主要差异 |
| --- | --- | --- | --- |
| A 纯本地离线优先 | P0–P3 | **28–58** | 不做 P4 云同步；共享 / AI / MCP / 服务端提醒不可用 |
| B 本地优先 + 可选云同步（推荐） | P0–P4 | **36–76** | 默认本地 + 可选云；保留现有服务端作为增强层 |
| C 维持在线 + 壳 / 离线增强 | P0（部分）+ P3 + 现有离线增强 | **13–25** | 不做本地数据层 / 可选账号；仍依赖服务端 |

- **推荐顺序**：先 P0（决策 + spike），再按用户选择进入 P1；P4 云同步与 P3 壳层可部分并行，但 P1 本地核心必须先闭环；不要在 P0 未验证时先接壳或先改认证。
- **与现有 2026-12-31 统一排期的关系**：新方向会改变 K6 服务端 PG / MySQL 与多实例的优先级和 K5 AI / MCP 的定位；若选择方案 A，K5 / K6 服务端路线需重新评估，K4 Android / Windows 真机范围可并入新客户端平台验证；若选择方案 B，现有服务端保留为可选云，K6 / K5 / K7 仍与云模式有关但排期需让位于本地核心；在用户裁定前不自动调整现有排期、不启动实现。

## 9. 与现有 2026-12-31 规划 / ADR 的关系

| 现有项 | 当前状态 | 新方向影响 | 建议处理 |
| --- | --- | --- | --- |
| K3 跨机备份 / 72h soak | 已取消（2026-12-31 裁定） | 不受影响；新的本地备份与 K3 不同，不能复用 K3 结论 | 保持取消；本地备份作为新方向独立评估 |
| K4 真机与互操作（B03 / B18 / B19 / B25 / B27） | 延后（仅未来 Android / Windows 有限评估） | 新客户端需要 Windows / Android 真机；壳层验证不等于原 K4 验收 | 保持 K4 延后；平台 spike 与真机验证需要单独授权 / 设备 |
| K5-A / K5-B AI / MCP | 已规划、待授权；需服务端 / 真实宿主 | 纯本地模式无服务端 AI / MCP；方案 B 云模式可继续；若未来本地模型 / 本地 MCP 另立设计 | 不改变现有 K5 文档；与方案边界对齐后再决定排期 |
| K6 / B47 PostgreSQL + MySQL / 多实例 | 已规划、待授权；多实例延后 | 单用户本地优先不需要服务端多库 / 多实例；方案 B 托管云仍可能需要；K6 可能降优先级但不可静默取消 | 用户裁定方案后再重排；不删既有评估 |
| K7 管理后台 / SMTP / 开放注册 | 待评估 | 纯本地无需注册 / SMTP / 管理后台；可选云 / 托管服务仍需要 K7 的账号、注册与管理决策 | 本地模式绕过 K7；云模式继续按 K7 评估 |
| ADR-001 / 002 / 003 / 004 / 005 / 006 / 019 | 已采纳 | 本地优先 / 可选账号 / 壳层 / 本地提醒会限定或取代其中部分结论；需新 ADR 与用户授权 | 不在本草案直接改 ADR；P0 写新 ADR 并标注旧 ADR 的适用范围 |
| 现有服务器 / 备份 / 质量门 | 已交付并归档 M0–M11 | 可选云模式继续复用；本地模式需要新的客户端测试矩阵与备份验收 | 保留现有成果；新增范围独立登记、独立验收 |

## 10. 待用户拍板点与前置验证

| 编号 | 决策点 | 建议默认 | 需用户明确 |
| --- | --- | --- | --- |
| D1 | 默认产品模式 | **方案 B：本地优先 + 可选云同步** | 选 A 纯本地 / B 本地优先 + 可选云 / C 维持在线 + 壳；是否接受本地模式牺牲部分共享 / AI / 服务端能力 |
| D2 | 账号模型 | 本地档案默认；云账号严格可选；匿名云账号不默认承诺 | 本地档案是否需要昵称 / 头像；云同步是否支持邮箱密码 / OIDC；是否需要匿名云账号及配额 / 清理策略 |
| D3 | 离线提醒范围 | 若要做本地提醒，先修订“提醒必须服务端算”红线；否则本地仅存规则、提醒依赖云模式 | 是否要求离线本地通知；可接受的到达率边界（Android / Windows 后台限制）；是否授权未来修改 `AGENTS.md`（需单独授权） |
| D4 | 客户端形态与发布 | PWA 保留 Web 入口；P0 验证 Tauri 2 双端；失败则 Capacitor Android + Tauri Windows | Windows / Android 优先顺序；是否接受 Tauri / Capacitor 技术栈与签名 / 自动更新 / 商店 / 侧载；是否接受双壳维护 |
| D5 | 本地存储、备份与加密 | shell 使用 native SQLite；PWA 使用 Dexie / 导出；备份 / 加密作为 P2 | native SQLite 是否统一；本地数据位置与备份频率；是否要求静态加密 / 口令 / SQLCipher；是否接受本地明文默认 |
| D6 | 本地与云能力边界 | 本地核心 + 云增强（共享 / AI / MCP / 服务端提醒）；附件先本地可选同步 | 哪些功能必须在纯本地可用；附件 / 背景 / 头像是否本地化；共享 / AI 是否只在云模式；现有服务端 JSON / ICS 迁移策略 |
| D7 | 与现有排期关系 | 先 P0 评估与 spike；不立即启动实现；K5 / K6 / K7 / K4 暂按原记录保留、待裁定重排 | 是否暂停 / 重排 K5 / K6 / K7；是否为 P0 分配容量；Windows / Android 设备与发布条件何时具备 |
| D8 | 目标设备与外部条件 | 先 Windows 10/11 + Android 中端机；具体版本 / SDK 在 P0 定 | Windows 版本、Android 最低版本 / 商店或侧载；真实设备、签名证书、HTTPS / 通知测试条件 |

**P0 前置验证（实现前必须闭环）**：

1. 静态 / SPA 化后的 Nuxt 页面在当前 Chrome 与目标 WebView 的可用性；`useRequestFetch` / SSR setup 依赖清单与最小替换方案。
2. Tauri 2 Windows + Android 或 Capacitor Android 的构建、签名、SQLite / 文件 / 通知插件 spike；若选 Electron，验证 Windows 内嵌 Nitro sidecar 的成本与体积；外部能力按官方文档与目标版本核验。
3. better-auth 的匿名 / 可选账号能力与本地档案绑定方案；不假设现有配置支持匿名，必要时设计本地 principal 与云绑定而非改现有 `user.id` 语义。
4. 本地存储耐久性、配额 / 清理、备份恢复、加密与导入 / 导出；浏览器 IndexedDB 与 native SQLite 的差异结论。
5. 本地提醒与系统后台限制；若不能达到可接受边界，明确改为仅云提醒。
6. 现有自托管服务端用户的数据迁移：服务端 JSON / ICS 导出 → 本地导入；本地数据接入云同步时的冲突 / 回滚；不读取真实用户数据。

## 11. 不做什么

- 不实现运行代码、不新增依赖 / 壳层配置 / 数据库 migration、不改 `server` / `pages` / `composables` / `shared` / `packages` 运行代码、不改环境变量或 `.env`、不改 `AGENTS.md`。
- 不创建阶段编号、不修改 `todo.md` 当前阶段、不启动 K5 / K6 / K7 / K4 或新增实现任务；不静默取消既有裁定与排期。
- 不伪造平台 / 真机 / 商店 / 通知 / 外部服务验证结果；不读取或提交真实用户数据、密钥、token；不 push / 发布 / 触发 release。
- 不把壳层评估的“包壳”当作本地优先完成；不把 Dexie 缓存当作完整离线数据层；不承诺未验证的离线提醒 / 后台必达 / 端到端加密。
- 不在本草案直接改 `docs/design/01-requirements.md` / `02-architecture.md` / `03-decisions.md` 正文；P0 决策后按项目流程写 ADR、改需求与架构并单独获得授权。

## 12. 证据与参考

- 现状数据（只读复算，2026-12-31）：`server/api` 112 个处理器 + `server/routes/mcp.ts`；113 个处理器中 110 个要求用户 / agent / 内部 cron 鉴权，公开入口为 `/api/auth/*`、`/api/health`、`/api/setup-status`；前端 26 个文件共 125 处 fetch / auth 符号引用；25 个 migration；17 个实体相关文件（含 `entities/index.ts`）；`package.json` 无 Tauri / Capacitor / Electron / SQLite-WASM 直接依赖。
- 认证 / 守卫：`server/utils/auth-config.ts`、`server/utils/auth.ts`、`middleware/auth.global.ts`、`server/api/setup-status.get.ts`、`composables/use-auth.ts`、`lib/auth-client.ts`。
- 本地离线 / 同步：`lib/offline-db.ts`、`lib/offline-read.ts`、`lib/offline-rejection.ts`、`composables/use-offline-sync.ts`、`composables/use-tasks.ts`、`composables/use-lists.ts`、`composables/use-smart-lists.ts`、`composables/use-tags.ts`、`composables/use-preferences.ts`、`server/api/sync/*`、`server/services/sync/*`、`server/services/sync/events.ts`。
- PWA / 平台：`nuxt.config.ts`、`plugins/pwa.client.ts`、`composables/use-pwa.ts`、`components/pwa-prompts.vue`、`pages/offline.vue`、`public/offline.html`、`tests/e2e/offline.spec.ts`、`docs/audits/2026-12-24-ui-c2-sync-mobile.md`、`docs/audits/2026-12-10-ui-offline-rejection.md`。
- 设计 / 决策：`docs/design/00-charter.md` §5、§7–§8（原生 App 非目标、平台策略、提醒必须在服务端算）、`docs/design/01-requirements.md` §4.5 / §4.7 / NFR、`docs/design/02-architecture.md` §1 / §3 / §5 / §6 / §11–§13、`docs/design/03-decisions.md` ADR-001 / 002 / 003 / 004 / 005 / 006 / 019 / 023 / 037、`docs/design/09-shell-evaluation.md`、`docs/design/13-backup-restore.md`。
- 服务端数据 / 备份 / 提醒：`server/database/index.ts`、`server/database/migrations/`、`shared/validation/env.ts`、`server/services/reminders/index.ts`、`server/services/calendar/index.ts`、`docs/guides/deployment.md`。
- 规划与既有裁定：`docs/plan/backlog.md`、`docs/plan/todo.md`、`docs/plan/drafts/2026-12-31-next-stage-planning.md`（K3 取消、K4 延后、K5 双轨、K6 兼容、K7 评估与 §8 统一排期）。
- 外部框架能力边界：Tauri 2 / Capacitor / Electron 的移动端、插件与发布能力依赖官方文档与目标版本；本草案只给方向性对比，P0 spike 必须用实际安装版本核验，不以旧壳层评估估算替代验证。

## 13. 用户反馈与暂定方向（2026-12-31 后续）

> 本节记录用户对评估决策卡的回复；不改写 §1–§12 的评估依据，只记录当前暂定方向与设计讨论边界。

- **用户反馈要点**：方案 C 目前先维持在线；本地优先与本地离线优先先聊设计；不着急迁移到本地优先，也不打算马上迁移到本地；不用着急。
- **当前暂定方向**：**方案 C（维持在线架构，桌面 / Android 壳层按需另行评估）作为近期基线**；不启动本地优先 / 纯本地 / 可选云同步迁移。现有服务端权威、强制账号、服务端提醒、PWA 等架构与 ADR 保持不变；不修改 ADR / 需求 / 架构正文。
- **本地优先与离线优先（方案 A / B 内容）**：保留为**设计讨论**，不进入排期、不登记当前阶段、不授权实现；`docs/plan/backlog.md` 的 B48–B50 调整为仅设计讨论（未排期、未授权）。用户明确表示不急于迁移，未来是否迁移由用户另行发起。
- **后续设计讨论议题（只设计、不实现）**：
  1. 目标边界：纯本地 / 本地优先 + 可选云同步分别要保留哪些能力（共享、AI / MCP、服务端提醒、附件）？
  2. 本地数据：原生 SQLite vs IndexedDB / Dexie；本地 schema、附件、备份 / 导入导出、加密与设备丢失。
  3. 身份：本地档案、可选云账号绑定、匿名云账号的取舍；与现有 better-auth / OIDC / `user_id` 稳定性的关系。
  4. 离线提醒：是否需要本地通知；是否需要修订“提醒必须服务端算”的红线与 `AGENTS.md`（需用户单独授权）。
  5. 离线同步与冲突：本地写范围、全实体 outbox、LWW / 冲突副本、多端离线同时编辑与共享边界。
  6. 客户端壳层：方案 C 下 Windows / Android 客户端是否先做 PWA 增强还是 Tauri / Capacitor / Electron 壳；本地打包与签名 / 发布。
  7. 迁移与回滚：现有服务端 JSON / ICS / 备份导出导入本地、本地数据回到云端的路径与验收（未来如启动）。
- **当前不做**：不实现方案 A / B / C 中任何新代码；不创建阶段、不调整 K5 / K6 / K7 / K4 既有排期；不修改 ADR / 需求 / 架构正文；不修改 `AGENTS.md`；不 push / 发布。设计讨论结论另行记录后再决定是否更新需求、ADR 与排期。
- 2026-12-31 后续用户选择先讨论「目标与能力边界（推荐）」，讨论稿见 §14。

## 14. 设计讨论 1：目标与能力边界（2026-12-31 后续）

> 用户选择先聊「目标与能力边界」。本节只记录设计讨论建议与待确认边界；不改变 §13「方案 C 暂维持在线、不迁移、不实现」的当前结论，也不代表未来方案已获授权。

### 14.1 要回答的问题

1. “开箱即用”最低要覆盖哪些任务闭环：不登录、无后端、首次启动即可完成哪些事？
2. “本地离线优先”的离线核心范围：哪些功能必须在本地可用，哪些可以降级或仅在线？
3. 哪些能力只能属于云 / 在线模式：共享、AI / MCP、服务端提醒、推送、多端同步、附件云存储？
4. 本地提醒与本地附件是否纳入本地核心；若纳入，是否会触碰“提醒必须服务端算”与现行 `AGENTS.md` 红线？
5. 本地模式与云模式如何在同一产品中并存，用户是否能明确知道当前数据所在与能力边界？

### 14.2 建议的目标分层

| 模式 | 定位 | 数据 / 身份 | 可用能力 | 与当前方案 C 关系 |
| --- | --- | --- | --- | --- |
| **当前在线模式（方案 C）** | 现阶段的唯一实现路线与默认交付 | 服务端 SQLite / 文件；better-auth 邮箱账号；服务端权威 | 现有已交付：共享、服务端提醒、Web Push / 外部通道、附件、导出导入、PWA、agents / MCP 基础；K5-A / K5-B（真实 AI 运行时与外部宿主联调）仍为已规划未授权 | **保持不变**；本轮不迁移、不改实现 |
| **本地模式（未来设计目标）** | 无后端、无强制账号、可离线使用核心任务管理 | 本地档案 + 本地数据（SQLite 或 IndexedDB）；无云账号 | 本地核心（必须）；本地导出 / 备份；可选本地附件 / 本地提醒（待 Q2 / Q3） | 未来可选，不启用；需用户另行授权设计 / 实现 |
| **云连接模式（未来设计目标）** | 本地优先 + 用户显式连接云服务 | 本地档案可选绑定云账号；本地继续可用 | 在本地核心之上增加多端同步、共享、服务端提醒 / 推送、云端附件与备份；AI / MCP 按 K5 规划（未授权实现） | 未来可选，不启用；服务端可复用现有 Nitro 能力 |

> 设计建议：未来将“本地模式”和“云连接模式”作为同一客户端的能力层，而不是要求普通用户先自建服务端；当前方案 C 继续保留，不因本节设计讨论改变现状。

### 14.3 能力边界矩阵（建议，待确认）

| 能力域 | 本地模式（未来） | 云连接模式（未来） | 当前方案 C（现状） | 边界建议 / 备注 |
| --- | --- | --- | --- | --- |
| 首次启动与身份 | 本地档案；无需邮箱 / 密码 / 服务端 | 本地档案 + 可选云账号绑定 / 登录 | 必须邮箱 + 密码登录 | 本地模式默认无强制账号；匿名云账号不在基础边界内，另评 |
| 列表 / 分组 / 任务 / 步骤 / 标签 | **本地必须** | 本地可用 + 同步 | 全部服务端 | 对应 §4.2 / §14.4 核心清单；本地数据模型需覆盖全部实体 |
| 我的一天 / 智能清单 / 搜索 / 快速添加 | **本地必须** | 本地可用 + 同步 | 数据 / 查询走服务端；快速添加解析已复用 `shared/quick-add`（客户端） | 复用 `shared/quick-add` 与本地查询；搜索需本地索引 / 过滤 |
| 重复规则 / occurrence 完成 / 日历视图 | **本地必须** | 本地可用 + 同步 | 服务端 `/api/calendar` 与 recurrence | `shared/recurrence`、`shared/calendar` 可复用 |
| 回收站 / 软删除 / 偏好 / 主题 / i18n / 快捷键 | **本地必须** | 本地可用 + 偏好可同步 | 服务端偏好 + 本地主题 / i18n | 偏好默认本地持久化；云同步为可选项 |
| 本地导出 / 导入（JSON / Markdown / ICS） | **本地必须** | 本地与云端均可导出 / 导入 | 服务端导出 / 导入 API | 数据主权底线；必须带 schema 版本与幂等策略；复用 `shared/ics` / `shared/validation` |
| 本地备份 / 恢复 / 加密 | **本地必须**（备份 / 恢复）；可选静态加密 | 可选云端备份；本地备份保留 | 服务端 `VACUUM INTO` / 目录备份；无客户端备份 | 本地备份不得裸拷 WAL；需拒绝覆盖、恢复校验与明确路径 |
| 提醒（规则 / 通知） | 待 Q2：建议本地保存规则，是否本地通知需单独授权；**不承诺 ±60 秒** | 服务端精确提醒 + Web Push / 外部通道 | 服务端 cron + claim + 推送 | 若做本地通知会触碰“提醒必须服务端算”红线与 `AGENTS.md`，需单独授权与 ADR |
| 推送 / Web Push / 外部通道 | 不可用 | 可用（依赖服务端） | 可用（依赖服务端） | 仅云 / 在线模式；本地 UI 明示边界 |
| 附件 / 背景 / 头像 | 建议可选本地文件；本地核心不以附件为前置 | 可用 + 云存储 / 同步 | 服务端文件 + API | 需明确本地文件路径、备份与可选云同步；大文件不进基础 outbox |
| 共享列表 / 成员 / 邀请 / 权限 / 共享通知 | 不可用 | 可用（真实云账号） | 可用 | 共享必须依赖云账号与云权限；本地模式不模拟共享 |
| AI / MCP / Agent | 不可用（除非未来本地模型 / 本地 MCP 另立设计） | 规划可用（依赖 K5-A / K5-B，未授权实现） | 现有 agents / MCP 基础；真实 AI 运行时属 K5 规划 | 本地模式不默认包含 AI / MCP；不把云端能力标记为离线可用 |
| 多端同步 / SSE / 冲突 | 仅手动导出 / 导入；不做自动同步 | 可用；扩展为全本地实体同步 + 冲突箱 | 服务端 change_log / SSE 单实例 | 本地模式不承诺自动多端；云模式冲突建议沿用 LWW + 冲突副本，不默认 CRDT |
| 管理后台 / SMTP / 注册 | 不需要 | 可选，按 K7 评估；托管云仍需注册 / 管理决策 | 维护者 CLI；无管理后台 / SMTP | 本地模式不需要账号与 SMTP；不夹带管理后台 |
| 服务端多实例 / PostgreSQL / MySQL（K6） | 不需要 | 云服务扩展时再评估 | 一期 SQLite 单实例 | 不因本地模式自动改 K6；云模式按原规划条件评估 |

### 14.4 建议的本地核心范围（能力优先级：必须 / 可选）

> 本节「必须 / 可选」表示能力优先级，不是 §8 的交付阶段编号 P0–P4；阶段划分见 §8。

**本地核心（必须，开箱即用最小闭环）**：

- 本地档案（昵称可选、无邮箱 / 密码 / 服务端注册）
- 列表 / 分组 / 任务 / 步骤 / 标签 / 智能清单 / 我的一天
- 快速添加解析、重复规则与 occurrence 完成、日历视图
- 搜索、回收站 / 软删除恢复、偏好 / 主题 / i18n / 快捷键
- 本地 JSON / Markdown / ICS 导出与导入
- 本地备份 / 恢复（带校验与拒绝覆盖）

**本地增强（可选，视平台与用户确认）**：

- 本地附件 / 背景 / 头像文件
- 本地提醒通知（需 Q2 单独授权，并受平台后台限制）
- 本地静态加密（口令或 OS keychain；需威胁模型）
- 从现有服务端 JSON 导出 / ICS 导入本地（迁移路径，未来授权后设计）

**仅云 / 在线能力（不在本地核心承诺）**：

- 共享列表、成员 / 邀请 / 权限 / 共享通知
- AI / 代理 / MCP 工具
- 服务端 cron 精准提醒、Web Push、外部通知通道
- 自动多端同步、OIDC、管理后台 / SMTP / 注册与配额
- 云端附件存储、云端备份 / 多实例扩展

### 14.5 边界原则与 UX 约定建议

1. **模式可见**：未来客户端明确显示「仅本地 / 已连接云同步」；当前方案 C 不展示假切换，不改变现有登录与云端体验。
2. **不可用要解释**：本地模式对共享 / AI / 推送等能力禁用并解释原因，提供“连接云同步后可用”的升级路径，不静默隐藏或伪造入口。
3. **本地数据可离开**：本地导出 / 备份必须不依赖云服务端；用户可拒绝云同步并继续使用。
4. **不静默上传**：从本地模式升级云连接必须显式确认上传 / 合并；当前方案 C 的既有用户不自动迁移。
5. **提醒诚实边界**：本地模式不承诺离线 / 后台必达；服务端提醒仍是云模式能力；是否允许本地通知由用户另行决定并修订红线。
6. **不扩大范围**：本边界只讨论产品与能力，不启动实现、不创建阶段、不改现有 ADR / 需求 / `AGENTS.md`。

### 14.6 待用户确认的问题（本议题 Q1–Q6）

> 2026-12-31 后续用户已确认按建议默认执行 Q1–Q6；确认记录见 §14.7 与 §15 开头的说明。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q1 | 本地核心（必须）清单是否认可（§14.4） | 认可当前必须清单；附件与本地通知放可选 | 是否有必须加入核心的能力 / 是否去掉某类功能 |
| Q2 | 离线提醒边界 | 本地仅保存提醒规则，不承诺本地通知；云模式提供精准提醒 | 是否需要本地 best-effort 通知；若需要，是否授权未来修订“提醒必须服务端算”与 `AGENTS.md` |
| Q3 | 本地附件 / 背景 / 头像 | 放可选，不作为本地核心前置 | 是否要求本地核心即支持附件 / 背景 / 头像 |
| Q4 | 本地模式多端 | 仅手动导出 / 导入；不承诺无云多端同步 | 是否需要局域网 / 无云同步（建议不做，单独立项） |
| Q5 | 能力不可用时 UI 形态 | 禁用并解释，提供连接云同步入口 | 是否接受“禁用 + 说明”，还是隐藏入口 |
| Q6 | 本地模式与方案 C 关系 | 保持方案 C 当前实现；本地模式只做设计讨论，未来另行授权 | 是否同意该边界，或希望调整优先级 / 范围 |

### 14.7 下一步

- 本议题先收束为“本地核心（必须）+ 云增强 + 明确仅云能力 + 离线提醒 / 附件 / 多端边界待确认”；确认后再进入下一个设计议题（建议依次：本地存储 / 备份 / 加密 → 身份与账号绑定 → 离线提醒与同步冲突 → 壳层与迁移）。
- 当前仍不实现、不迁移、不改 `AGENTS.md` / ADR / 需求 / 架构正文；等待用户对 Q1–Q6 的反馈。
- 2026-12-31 后续：用户确认 §14 Q1–Q6 默认边界，选择继续「本地存储、备份与加密」议题，见 §15。

## 15. 设计讨论 2：本地存储、备份与加密（2026-12-31 后续）

> 用户已确认 §14 Q1–Q6 默认边界并进入本议题。以下为本地模式（未来设计目标）的存储、备份与加密讨论稿；当前方案 C 保持不变，不实现代码、不建表、不改依赖 / 构建 / 配置 / `AGENTS.md`，也不代表未来已获授权。

### 15.1 设计前提

- 依据 §14：本地核心（必须）包含列表 / 任务 / 步骤 / 标签 / 智能清单 / 搜索 / 快速添加 / 重复与日历 / 回收站 / 偏好 / JSON+Markdown+ICS 导出导入 / 本地备份恢复；附件、本地通知、静态加密属于可选增强；共享、AI / MCP、服务端提醒、推送、自动多端仅云 / 在线。
- 本地 schema 是客户端专用模型，**不复用、不直接复制服务端 SQLite 文件**：服务端的 `user` / `session` / `account` / `verification`、共享成员 / 邀请、agents / ai_runs / mcp_requests、push / notification_channels、audit_log、share_notification_events 等不属于本地核心；提醒规则若保留编辑入口，本地只保存规则、不本地调度（见 §14 Q2）。
- 当前方案 C 的 PWA / 服务端在线模式、备份脚本与 M11 备份恢复能力不受本节影响；本地存储方案只在未来本地模式获得授权后实施。

### 15.2 本地存储引擎与布局建议

| 选项 | 优点 | 风险 / 成本 | 建议 |
| --- | --- | --- | --- |
| **原生 SQLite（Shell 内）** | 事务 / 索引 / 单文件；可做安全备份、完整性校验、静态加密（需验证 SQLCipher / 驱动支持）；适合 1000+ 任务与多实体本地事务 | 需要壳端 SQLite 插件或原生绑定（Tauri SQL / rusqlite 或 Capacitor SQLite，按 P0 spike 验证）；需维护本地 schema / migration；WebView 与原生边界调试 | **Shell 本地模式的主库**（推荐） |
| **IndexedDB / Dexie** | 与现有 PWA 客户端复用最高；无需原生插件；浏览器 / WebView 通用 | 配额与浏览器清理不可控；备份需 JSON 导出；缺少完整 SQL 事务 / 索引能力；加密与迁移能力弱 | 保持为当前 PWA 在线缓存；**不作为本地模式主库**；若未来做 PWA 本地模式，单独设计 Dexie adapter |
| **SQLite WASM + OPFS** | 浏览器内可运行 SQLite，避免两套查询语义 | 包体 / 启动 / 浏览器兼容需测；持久化仍受 OPFS / 配额影响；现有架构明确起步不引入 | 备选方案，非默认；需单独 spike |
| **本地 JSON / 文件** | 便于人工阅读与导出 | 无索引 / 事务 / 并发保护，易损坏；大列表性能差 | 只作为导出 / 迁移格式，不做主库 |

- **建议**：未来本地模式只在 Windows / Android Shell 中提供原生 SQLite；PWA 保持方案 C 在线模式。这样避免同时维护 SQLite 与 Dexie 两套本地主库语义；若未来要让 PWA 也本地优先，再单独立项评估 Dexie 适配。
- **原生数据目录布局建议**（具体路径按平台规范）：

```text
<user data dir>/caomei-todo/
  local/
    caomei-todo.sqlite      # SQLite 主库（WAL / SHM 由 SQLite 管理，禁止裸拷）
    attachments/            # 可选增强；未启用时不创建
    backgrounds/            # 可选增强
    avatars/                # 可选增强
  backups/                  # 本地备份集（数据库快照 + manifest；可选附件目录）
  exports/                  # 用户触发的 JSON / Markdown / ICS 导出
```

- **避免把运行中的 SQLite 主库放在 OneDrive / Google Drive 等实时同步目录**（锁与冲突可能损坏 WAL 数据库）；备份 / 导出目录可选用户目录并提示敏感数据风险；数据目录默认仅当前用户可读写（POSIX 0700 / 0600 可用时收紧，Windows 依赖 ACL / 用户目录隔离，需在 P0 spike 验证权限语义）。
- 本地档案：首版每个安装一个默认本地档案（未来可扩展多档案目录）；本地档案 id 使用 UUIDv7 并存入 meta，为未来可选云账号绑定保留稳定映射；本地不存邮箱 / 密码 / 会话。
- 数据库打开参数建议：WAL、`foreign_keys=ON`、busy timeout；启动时 `integrity_check`（快速 / 定期）与 schema 版本检查；异常时只读 / 提示恢复，不自动删除或重建数据库。

### 15.3 本地 schema 草案（设计级，不建表）

| 表 / 对象 | 内容 | 说明 |
| --- | --- | --- |
| `meta` / `schema_migrations` | schema 版本、应用版本、profileId、创建时间、设备本地标识 | 迁移与兼容性校验入口；不含密钥 |
| `profile` | 本地档案 id、昵称、可选头像引用、本地设置引用 | 首版单档案；无邮箱 / 密码 |
| `list_groups` / `lists` | 分组、列表、颜色 / 图标 / 背景键 / 排序模式 / 软删除 / 排序 | 复用 `shared/types` / validation 与 UUIDv7 |
| `tasks` / `task_steps` | 任务、步骤、到期 / 启动 / 计划时间、重复规则 / `next_occurrence_at` / `my_day_on` / 排序 / 版本 / 软删除 | 时间统一 UTC ISO 文本 + IANA 时区；步骤独立表 |
| `tags` / `task_tags` | 标签与任务关联 | 标题 / 备注搜索在本地实现索引或过滤 |
| `task_occurrences` | 重复任务 occurrence 完成 / 跳过记录 | 复用现有 occurrence 语义 |
| `reminders` | 提醒规则（若保留编辑入口） | 仅存规则、不本地调度；`reminder_fires` / 外部通道属于服务端 |
| `preferences` | 常规偏好、主题、i18n、快捷键、周开始等 | 本地持久化；云同步未来可选 |
| `local_changes` / `outbox`（预留） | 未来云同步的本地操作日志 / 脏标记 / 幂等键 | **设备本地临时状态**；备份默认排除 / 恢复时重置（见 §15.4） |
| `sync_state`（预留） | 未来云同步 cursor / 绑定账号元数据 | 仅云连接模式使用；本地模式为空 |
| `attachments`（可选） | 本地附件元数据与相对路径 / 大小 / 哈希 | 仅本地增强启用时；不存绝对路径；禁止路径穿越 |
| `backup_meta`（可选） | 最近备份时间 / 位置 / 轮转记录 | 不存密钥；备份集 manifest 独立校验 |

- 约束建议：UUIDv7 主键、UTC ISO 时间文本、整数间隙排序、软删除 + 回收站；索引按列表 / 状态 / 软删除、到期、我的一天、下一次 occurrence、步骤排序、标签关联建立；本地 schema 与导出格式都带 `schemaVersion`。
- **迁移规则**：只做前向 migration，编号顺序执行；迁移前自动本地备份；迁移在事务中执行，失败回滚并保留旧库 / 备份；遇到更高版本 schema 拒绝写入并给出版本提示；不自动删除数据库或静默重建；导入导出遇到不支持版本 fail-closed。

### 15.4 本地备份与恢复设计

| 项 | 建议 | 说明 |
| --- | --- | --- |
| 备份格式（Shell） | SQLite 安全快照 + `manifest.json`（备份版本、应用 / schema 版本、profileId、创建时间、integrity、表行数、可选文件数、sha256）；启用附件时附相对目录 | 参考服务端 M11 manifest 思路但独立实现；**禁止裸拷 WAL 数据库文件**；快照使用 SQLite 在线备份 API / `VACUUM INTO`（按所选驱动支持验证） |
| 备份格式（PWA） | 不提供本地模式主库；若未来单独支持 PWA 本地模式，用带 schemaVersion 的 JSON 全量导出 | 不承诺浏览器内 SQLite 文件备份；不混淆当前服务端导出 |
| 手动 / 自动触发 | 手动备份随时可用；schema migration 前自动备份；可配置每日 / 定期自动备份（如应用启动后 / 退出前，阻塞风险低时） | 是否自动与频率待 Q9；备份失败不得阻塞正常使用但需可见提示 |
| 备份位置与轮转 | 默认 `backups/`；保留最近 N 份（建议默认 7 份 + 迁移前快照，可配置）；可让用户另存到外部目录 | 外部备份位置提示明文 / 加密风险；旧备份清理只删除明确路径文件，遵守项目不批量删除红线 |
| 导出与备份区别 | JSON / Markdown / ICS 导出用于数据带走与人工阅读；备份用于完整恢复 | 导出不替代完整备份；JSON / Markdown / ICS 可能明文包含标题 / 备注，需提示 |
| 恢复流程 | 选择备份 → 校验 manifest / 大小 / integrity / schema 版本 → 校验 manifest 与备份内相对路径限制在目标目录内（拒绝绝对路径、`..` 与符号链接）→ 在临时目录组装恢复 → 校验表计数与文件数 → 保留现有数据为 `.bak-<时间戳>`（默认拒绝直接覆盖）→ 原子换入 → 重启 / 重新打开 | 任何校验 / 写入 / 迁移失败必须保持原数据不变并清理临时文件；更高版本 schema 拒绝；旧版本仅在支持范围内恢复并先备份；manifest 内 sha256 仅检测意外损坏，不能防篡改，防篡改依赖加密（AEAD）或受保护的备份位置 |
| 恢复与同步状态 | 备份包含规范本地数据 + 偏好；默认**排除或重置** `local_changes` / `outbox` / `sync_state`，恢复后不自动上传 / 不重放旧操作 | 避免恢复后重复 push / 跨设备误推送；若用户有未同步本地改动，应在备份前提示或显式打包（未来云模式另设计） |
| 恢复后行为 | 不自动触发云同步 / 上传；本地可用；用户确认后按未来云模式重新校对 / 合并 | 本地备份不等于云备份；不承诺跨设备恢复，需用户自行复制备份集 |
| 损坏 / 失败处理 | 校验失败 / 中断 / 空间不足 -> 原数据保留、提示错误、可重试；不自动删除旧备份 | 记录不含正文的错误摘要；需要人工确认清理 |

- **备份安全**：备份文件默认只当前用户可读写；若数据库 / 配置启用静态加密，备份必须同样加密（否则备份绕过加密）；明文备份需用户显式确认并提示风险；备份 manifest 不写任务标题 / 备注等正文。
- **与服务端备份区别**：服务端 `scripts/backup-database.mjs` / M11 备份不适用于客户端路径 / 权限；未来客户端备份独立实现与验收，不把服务端 `db:backup` 当作客户端备份。

### 15.5 本地加密与密钥管理设计

| 方案 | 保护范围 | 优点 | 风险 / 限制 | 建议 |
| --- | --- | --- | --- | --- |
| **OS 全盘 / 用户目录加密（基线）** | 设备丢失 / 关机后的磁盘 | 无应用改造成本；平台原生 | 解锁状态或共享 OS 账户下不能防本机读取；备份到外部仍明文 | 作为本地模式**默认基线**，必须文档告知 |
| **SQLCipher / 全库加密（原生）** | SQLite 主库（含索引 / 文本 / 元数据） | 应用层查询仍可正常解密；整库保护；可配合加密备份 | 需验证 Tauri / Capacitor / rusqlite 对 SQLCipher 的支持与性能；口令丢失不可恢复；迁移 / 备份需用加密能力 | 推荐作为**本地增强（可选）应用层静态加密**首选；是否默认启用待 Q11 |
| **字段级 AES-GCM（应用层）** | 敏感字段（标题 / 备注等） | 不依赖 SQLCipher；可按字段选择 | 加密后无法本地索引 / 搜索；元数据泄露；密钥 / 迁移复杂度高 | 仅当全库加密不可行且用户明确需要时评估 |
| **WebCrypto / IndexedDB 加密（PWA）** | 浏览器内应用数据 | 可在 Web 端补充 | 密钥保护弱于 OS keychain；XSS / 同源脚本可读；不适合作为强静态加密承诺 | **不建议作为强保证**；PWA 不宣称应用层加密，仅依赖浏览器 / OS |
| **密钥管理** | — | — | — | 原生优先随机数据密钥存入 OS keychain / Keystore，或用户口令经 Argon2id / scrypt 派生；提供可选恢复密钥（用户保存）并明确“丢失不可恢复”；无服务端托管 / escrow；密钥不写日志、导出、备份或 manifest |

- **建议默认**：本地模式默认依赖 OS 设备加密 / 用户账户隔离；应用层静态加密（SQLCipher 或 keychain 包装密钥）作为本地增强（可选），由用户显式开启；若开启，则备份也必须加密，并提示口令 / 恢复密钥丢失不可找回。
- **与密钥相关的诚实边界**：若未来启用可选云同步，按当前服务端架构服务端需要可读数据（搜索 / 共享 / AI 快照），因此本地静态加密**不等于**端到端加密；端到端加密需单独立项并会牺牲云搜索 / 共享 / AI 能力。当前方案 C 的频道配置 AES-GCM 仅用于通知频道配置，不是本地数据加密。
- **导出与删除**：JSON / ICS / Markdown 导出默认为明文，UI 必须提示；加密备份需要同时保护附件（若有）；口令变更 / 密钥轮换需重加密数据库与生成新备份，旧备份处理需用户确认；SSD / 快照 / 系统备份下“安全删除”只能尽力而为，需在文档说明；日志与错误信息不输出任务正文或密钥。

### 15.6 与未来云同步 / 多端的边界

- 本地备份 / 恢复只在本地模式生效，不等于多端同步；本地模式多端仍按 §14 Q4 仅手动导出 / 导入。
- 未来云连接模式的同步需要单独的 `local_changes` / outbox、冲突与账号绑定设计；本地 schema 与服务端 DTO 通过适配层转换，不直接共用服务端数据库文件。
- 恢复本地备份后不得自动 push 到云端；若用户处于云连接模式，必须先完成本地恢复、校验与用户确认，再走未来同步设计的 reconciliation；不同设备 / 不同 profile 的备份集需校验 profileId / schema 兼容性。
- 当前方案 C 的服务端备份 / 恢复（M11.1 / M6.3.1）继续按既有文档运行，不因本节改变。

### 15.7 验证与 spike 清单（未来授权后）

1. Tauri 2（Windows / Android）或 Capacitor Android 的原生 SQLite 插件可用性、事务、索引与大数据量（1000+ 任务）性能；与当前方案 C 的 PWA 不冲突。
2. 安全备份 API / `VACUUM INTO` 在所选驱动上的行为；WAL 模式下禁止裸拷验证；备份校验、临时目录组装、原子换入与失败回滚测试。
3. SQLCipher 或原生密钥管理（Windows DPAPI / Credential Manager / Android Keystore）的可用性、性能与打包体积；口令 / 恢复密钥丢失的 fail-closed 行为；加密备份与恢复测试。
4. Windows ACL / POSIX 权限、外部备份目录、路径穿越 / 符号链接防护、附件文件名与相对路径校验。
5. 导出 / 导入 schemaVersion 兼容、损坏备份检测、磁盘满 / 中断 / 并发启动等异常路径。
6. 当前方案 C 在线模式与未来本地模式共存 / 迁移边界：不自动迁移现有 PWA / 服务端数据；迁移另立设计。

### 15.8 待用户确认的问题（本议题 Q7–Q12）

> 2026-12-31 后续用户已确认按建议默认执行 Q7–Q12；确认记录见 §15.9 与 §16 开头说明。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q7 | 本地主库引擎 | Shell 本地模式用原生 SQLite；PWA 保持方案 C 在线，不做本地模式主库 | 是否接受原生 SQLite（Tauri / Capacitor 插件待 spike）；是否需要未来的 PWA 本地模式（另设计 Dexie / SQLite WASM） |
| Q8 | 本地档案与 schema | 每个安装一个本地档案；独立本地 schema；前向 migration；不直接复制服务端 DB | 是否需要多档案；是否同意本地 schema 与导出格式带 schemaVersion |
| Q9 | 备份触发 / 轮转 | 手动 + migration 前自动 + 可配置每日备份；保留最近 7 份；独立 manifest；导出与备份分开 | 自动备份频率 / 保留份数；是否默认开启自动备份；备份位置选择 |
| Q10 | 恢复语义 | 校验后临时目录组装、默认保留旧数据为 `.bak-*`、拒绝更高 schema、失败回滚；备份排除 / 重置 outbox 与 sync_state | 是否接受拒绝覆盖默认；是否允许把未同步 outbox 纳入备份（建议不纳入） |
| Q11 | 加密默认 | 依赖 OS 设备加密；应用层静态加密为本地增强（可选）（SQLCipher 或 keychain 包装密钥）；加密时备份必须加密；无 escrow；口令丢失不可恢复 | 是否要求默认开启应用层加密；是否接受无服务端密钥托管；是否需要恢复密钥 / 口令策略 |
| Q12 | 附件 / 备份范围 | 附件仍为本地可选增强（§14 Q1 / Q3 已确认）；启用后纳入本地备份集 manifest；未启用时不创建目录、不阻塞备份 | 启用本地附件后，是否默认纳入备份集与默认备份范围 |

### 15.9 下一步

- 本议题收束建议：原生 SQLite 主库 + 独立本地 schema + manifest 安全备份 + 默认 OS 加密 / 本地增强（可选）应用层加密 + 备份排除同步临时状态；不实现、不建表、不改方案 C。
- 用户确认 Q7–Q12 后，下一个设计议题建议为「身份与账号绑定」（§13 议题 3）：本地档案、可选云账号绑定、匿名云账号边界与 better-auth / OIDC / `user_id` 的关系。
- 2026-12-31 后续：用户确认 §15 Q7–Q12 默认方案，选择继续「身份与账号绑定」议题，见 §16。

## 16. 设计讨论 3：身份与账号绑定（2026-12-31 后续）

> 用户已确认 §15 Q7–Q12 默认方案并进入本议题。以下为未来本地模式 / 本地优先 + 可选云连接模式的身份与账号设计讨论稿；当前方案 C（better-auth 强制邮箱账号、服务端权威）保持不变，不实现代码、不建表、不改 ADR / 需求 / 架构正文 / `AGENTS.md`，也不代表未来已获授权。

### 16.1 事实基线与设计前提

- 现有服务端认证由 better-auth 管理：仅启用 `emailAndPassword`；`user` / `session` / `account` / `verification` 表；`ALLOW_REGISTRATION` 默认 `false`（空库首用户可注册）；无 SMTP / 邮箱验证 / 找回密码（ADR-037）；无 anonymous provider；会话 cookie 为 HttpOnly / SameSite，30 天过期；`SESSION_SECRET` 至少 32 字符；限流按 IP / 路由配置；`trustedOrigins` 固定为 `APP_URL` 与本地开发地址。
- 所有业务 API 以 `user.id` 作为 `owner_id` / 成员 principal / agent owner；全局路由守卫强制登录；`user.id` 必须稳定（ADR-003），二期 OIDC（caomei-auth）通过 `account` 表 `(provider, subject)` 绑定现有 `user.id`，不重建用户。
- 本地模式依据 §14 / §15：默认**本地档案**（无邮箱 / 密码 / 服务端注册，单安装单本地档案，UUIDv7 存入 meta）；本地核心必须不含云账号；云连接为未来可选能力层；当前方案 C 维持在线不变。
- 本议题只定义**身份与绑定关系**，不展开未来同步协议 / 冲突合并细节（另在同步冲突议题设计）；不把本地档案的 UUID 当作服务端 `user.id`，不直接迁移 / 上传本地数据除非用户显式确认。

### 16.2 身份分层模型

| 身份层 | 归属 | 标识 / 凭据 | 作用 | 当前状态 |
| --- | --- | --- | --- | --- |
| **本地档案（LocalProfile）** | 本机客户端 | 本地 UUIDv7（存本地 meta / profile）；昵称可选；无邮箱 / 密码 / 会话 | 本地数据 owner；离线 / 本地模式唯一身份；本地备份 / 导出归属 | 未来本地模式概念；当前方案 C 无此概念 |
| **云账号 / 服务端用户（CloudUser）** | 可选连接的 Nitro 服务端 | better-auth `user.id`（UUIDv7）；邮箱 + 密码（当前）或二期 OIDC；服务端 session | 云同步数据 owner；共享列表 / 成员 / 权限；agent owner；服务端提醒 / 推送 / AI / MCP 归属 | 当前方案 C 唯一身份；未来云连接模式可选 |
| **绑定关系（CloudBinding）** | 本机客户端（设备本地） | 本地 profileId ↔ 服务端 origin ↔ remoteUserId；绑定时间 / 状态；会话凭据存 OS 安全存储 | 连接本地档案与云账号；决定当前上传 / 同步目标；断开 / 重新绑定不影响本地数据 | 未来设计；不进入备份的凭据字段 |

- **ID 原则**：本地数据以 `localProfileId` 为 owner；云端数据以服务端 `userId` 为 owner；绑定关系是映射表，**不能把服务端 `userId` 改写成 `localProfileId`，也不能因绑定 / 解绑 / OIDC 重新生成 `user.id`**（ADR-003）。未来同步时由同步适配层把本地变更以已认证的云账号身份提交给服务端。
- **匿名与本地区别**：本地档案本身即“本地匿名使用”（无服务端身份、无邮箱）；“匿名云账号”是另一种需要服务端 principal 的方案，见 §16.5，默认不纳入 v1。

### 16.3 账号模式与建议

| 模式 | 是否需要服务端 | 首次使用 / 注册 | 云能力 | 恢复 / 安全 | 建议 |
| --- | --- | --- | --- | --- | --- |
| **M1 本地档案（默认）** | 否 | 打开即用，创建本地档案；无邮箱 / 密码 | 无（共享 / AI / MCP / 服务端提醒 / 推送 / 自动多端不可用） | 依赖本地备份 / 导出；设备丢失需本地备份恢复；无账号密码找回 | **本地模式默认基线**（§14 已确认） |
| **M2 本地档案 + 可选云账号绑定（推荐云模式）** | 可选（用户显式连接） | 本地继续可用；进入“连接云同步”时登录 / 创建云账号 | 云连接后增加多端同步、共享、服务端提醒 / 推送、云端附件 / 备份；AI / MCP 按 K5 规划 | 云账号沿用 better-auth 密码 / 会话 / 限流 / OIDC；本地数据本地备份独立 | **未来云连接模式推荐**；不强制普通用户登录 |
| **M3 匿名云账号（游客 principal）** | 是 | 服务端自动创建匿名 / 设备 principal；无邮箱密码 | 可云同步，但无恢复邮箱；升级正式账号需迁移 | 当前 better-auth 配置无 anonymous provider，需验证 / 自建；配额 / 滥用 / 清理 / 设备丢失找回难 | **不纳入 v1 默认**；若用户明确要求“云同步且绝不填邮箱”，单独立项与 spike |
| **M4 强制真实账号（现状方案 C）** | 是 | 先注册 / 登录才能使用 | 现有全部在线能力 | better-auth + CLI / 管理；无 SMTP 时自助找回受限 | 当前阶段保持；不作为未来本地模式默认 |

### 16.4 绑定、合并、断开与多设备流程

1. **首次启动（本地模式）**：不请求 `/api/setup-status` / `/api/auth/get-session`，不跳登录页；自动创建本地档案（昵称可稍后设置）；设置页显示「仅本地使用」；共享 / AI / 推送等入口禁用并解释（§14 Q5）。
2. **连接云同步（显式操作）**：
   - 在设置页选择“连接云同步”，输入 / 确认服务端地址（HTTPS 或 localhost 例外按服务端规则）；展示将上传的数据范围、本地能力与云能力差异、隐私说明、冲突 / 合并提示。
   - 登录现有云账号，或按服务端当前注册策略创建新账号（`ALLOW_REGISTRATION` / CLI 创建；本地模式不提供 SMTP / 注册后台；托管云注册策略属 K7 后续决定）；登录成功后写入设备本地 `cloud_binding` 元数据与安全存储凭据。
   - **不静默上传**：首次绑定需用户确认“将本地档案数据上传 / 合并到云端账号”；本地未确认前保持仅本地；若云账号已有数据，合并 / 冲突策略在同步设计中定义，本议题只要求先预览、确认与可取消。
3. **本地档案 ↔ 云账号映射**：
   - 每个本地档案同时只允许**一个活跃云绑定**（单服务端 origin + 单 remoteUserId）；绑定记录保存 server origin、remoteUserId、显示用邮箱 / 名称快照、绑定 / 连接时间；不保存密码 / 明文会话 token。
   - 同一云账号可在多台设备绑定各自本地档案（多端登录）；每台设备的本地档案 id 独立，云端 `user.id` 相同；本地变更以云账号身份提交，冲突按未来同步设计（LWW + 冲突副本）。
   - 同一本地档案切换不同云账号 / 不同服务端：需先显式“断开云同步”，并提示未同步改动；重新绑定前验证是否允许合并（默认不与另一个云账号自动混合数据）。
4. **断开云同步 / 退出**：
   - “断开云同步”：停止同步 / SSE / 上传，立即清除本地保存的会话凭据；绑定记录置为 revoked（保留不含敏感信息的最近一条供提示），**保留本地数据与本地档案**；云账号及其云端数据不受影响；未同步 outbox 需在断开前提示并让用户选择等待 / 导出 / 放弃。
   - “退出登录”若仅指云会话，语义同断开云同步；不使用“退出即删本地数据”；删除本地数据必须是独立危险操作，要求二次确认并可先备份 / 导出，删除后本地档案与绑定一并移除（云账号数据仍按云端单独删除）。
   - 云端账号被禁用 / 删除（维护者 CLI / 未来管理）：本地数据保留并转为仅本地可用；同步停止；401 / 403 显示明确原因与导出 / 重新绑定入口；不自动清除本地数据。
   - 云端删除账号与本地删除数据互相独立，UI 明示两者影响范围；不把本地备份当作云端删除证明。
5. **多设备**：每台设备各自创建本地档案并绑定同一云账号；首次登录 / 绑定不要求先有本地数据（可由云快照初始化）；设备丢失时依靠云账号或本地备份；本地备份默认排除会话凭据，`cloud_binding` 展示元数据按 §16.7 策略处理。

### 16.5 匿名云账号可行性与边界

- **当前事实**：better-auth 配置仅 `emailAndPassword`，`ALLOW_REGISTRATION=false`，无 anonymous / guest 插件启用；`user` 表依赖邮箱 / 密码 / 会话；所有 API 以 `user.id` 归属数据；如果直接做“匿名云账号”，需要新增 anonymous provider 或自定义 guest principal 与会话。
- **若未来确实需要（不默认）**：必须单独立项评估并满足：
  1. **滥用与配额**：注册 / 登录限流、存储 / 请求配额、垃圾数据清理、服务端容量保护；不能匿名无限创建账号。
  2. **升级路径**：匿名账号升级为邮箱 / OIDC 正式账号时保留同一 `user.id` 与数据 / agent / 共享关系；或明确迁移映射，不丢数据。
  3. **恢复与清理**：无邮箱无法找回；需明确设备丢失 / 卸载后的数据不可恢复预期；长期不活跃匿名账号的清理策略、导出窗口与通知。
  4. **与本地档案区别**：纯本地无需服务端账号即可满足“不强制注册”；匿名云账号只解决“需要云同步但不填邮箱”，不应把它当作本地模式前提。
  5. **技术验证**：spike 验证 better-auth anonymous 插件 / 自定义 guest 的会话、限流、禁用、清理与测试；当前代码未支持，不能写成已可用。
- **建议**：本地模式使用本地档案；云连接模式优先复用现有真实云账号（邮箱 + 密码，二期 OIDC）；匿名云账号暂不纳入 v1；若用户坚持需要，再单独设计并接受额外风险 / 成本。

### 16.6 数据归属、权限、共享与 OIDC 关系

- **本地数据**：`owner = localProfileId`；只在本机；无服务端权限校验（单机单人）；共享 / 成员 / 角色 / agent 均不本地模拟；本地模式不能加入共享列表，除非未来连接云账号并按共享设计同步。
- **云连接数据**：`owner = remoteUserId`；继续使用现有 owner / editor / viewer、邀请、审计、agent token、服务端权限与限流；云模式的共享 / AI / MCP / 服务端提醒沿用现有服务端身份与 `user.id`。
- **OIDC（ADR-003）**：二期 caomei-auth OIDC 仍通过现有 `account` 表按 `(provider, subject)` 绑定 `user.id`；本地档案绑定记录指向 `remoteUserId`，不因登录方式从邮箱切换 OIDC 而重建用户或丢失本地数据；解绑 OIDC 保留本地密码与本地档案；仅 OIDC 账号需先设置本地密码或保留其他登录方式才可解绑，本地档案数据始终不受影响；OIDC 接入前本地 / 云绑定可先使用邮箱密码。
- **注册 / SMTP / 管理后台（K7）**：本地模式不需要注册、SMTP 或管理后台；云连接复用现有服务端注册策略与维护者 CLI；若未来托管 / 开放注册，按 K7 方案另行决策（管理后台、邀请码或关闭注册），不因本地模式自动开放注册或引入 SMTP。
- **Agent / AI**：agent 以云账号为 owner；本地档案不能直接创建 / 拥有云 agent；连接云账号后按服务端现有 agent / K5 能力使用；本地模式不提供 AI / MCP（§14 已确认）。

### 16.7 会话、安全与本地绑定存储草案

| 项 | 建议 | 说明 |
| --- | --- | --- |
| 云会话凭据 | better-auth 会话 cookie / token 由壳端安全存储（OS keychain / Keystore / 安全 WebView cookie store）保存，**不写入本地 SQLite、备份、导出或日志** | 会话过期 / 刷新沿用 better-auth；断开云同步立即清理本地凭据；后续 spike 验证 Tauri / Capacitor 安全存储与 cookie 行为 |
| `cloud_binding` 元数据（本地 DB） | `id`、`serverOrigin`、`remoteUserId`、`remoteEmail/name`（展示快照）、`boundAt`、`lastConnectedAt`、`status`（active / disconnected / revoked）；**不含 token / 密码** | 一个本地档案最多一个 active 绑定；断开时将绑定记录置为 revoked（保留不含敏感信息的最近一条供提示） |
| 服务端地址 | 规范化 origin（HTTPS，localhost 例外符合服务端）；校验系统信任的 TLS 证书，禁止自动降级 HTTP（localhost 例外）；拒绝混合内容；登录前在确认页展示完整 origin；不同 origin 视为不同云环境 | 绑定必须记录 origin，避免同一 local profile 误连不同服务器；切换需显式断开 |
| CSRF / trustedOrigins / 限流 | 继续由 better-auth 与服务端 `trustedOrigins`、`Origin` / `Referer` 校验、rateLimit 处理；壳端不绕过 | 云连接模式仍通过 HTTP API 与 cookie 会话；不新增无鉴权接口 |
| 禁用 / 删除 / 失效 | 服务端 401 / 403 / 账号禁用：停止同步、提示、保留本地数据；用户可断开 / 导出 / 重新绑定 | 与现有 disabled / delete 语义一致；不因云端失效自动删除本地 |
| 备份 / 导出边界 | 本地备份默认排除会话凭据与 token；`cloud_binding` 展示元数据（`serverOrigin` + `remoteUserId`）默认包含、可在脱敏设置中排除；导出 JSON/ICS 不含凭据 | 恢复备份后不自动恢复云会话，需要重新登录 / 绑定 |
| 多档案（未来） | v1 不支持多本地档案；若未来支持，每个档案独立数据目录、独立 `cloud_binding` 与独立凭据命名空间 | 避免跨档案数据 / 账号混用；不纳入当前设计 |

### 16.8 UX 与状态标签建议

- **身份术语**：本地模式称「本地档案」，云连接后显示「已连接云同步 · <服务端 host> · <账号>」；不使用“注册 / 登录”作为本地模式首页必经步骤；不把本地档案称为“账号”以免与云账号混淆。
- **状态机**：仅本地 → 连接中（登录 / 绑定确认）→ 已连接云同步 → 连接异常（网络 / 会话过期 / 账号禁用）→ 已断开（本地数据保留）。
- **连接确认页**：登录前展示并让用户核对完整服务端 origin、云账号、将上传本地数据范围、云能力（共享 / AI / MCP / 服务端提醒 / 推送）、冲突 / 合并提示、隐私边界；取消不产生上传。
- **断开 / 删除确认**：断开前若存在未同步 outbox，提示等待 / 导出 / 取消；删除本地数据单独危险操作，说明云账号不受影响；个人中心 / 设置页不把“断开同步”与“删除账号”混为一谈。
- **当前方案 C 不变**：现有登录 / 注册 / 设置 / 个人中心流程继续按现有文档运行，不因未来设计改文案或实现。

### 16.9 与现有 K5 / K6 / K7 及当前方案 C 的关系

- **K5-A / K5-B**：AI / MCP 依赖云账号 / agent owner；本地模式无 AI / MCP；连接云账号后按 K5 规划（未授权实现）使用；本地档案不能替代云账号成为 agent owner。
- **K6 / B47**：本地模式不需要多实例 / PG / MySQL；云连接模式仍复用现有 Nitro 服务端，K6 优先级不因本议题自动改变。
- **K7**：本地模式无注册 / SMTP / 管理后台；云模式沿用现有注册策略与 CLI，托管 / 开放注册仍按 K7 评估；不自动启用公开注册。
- **当前方案 C**：保持 better-auth 强制账号与现有全部在线能力；本节仅为未来本地模式 / 云连接模式设计讨论，不改变现状。

### 16.10 验证与 spike 清单（未来授权后）

1. 壳端安全存储（Windows DPAPI / Credential Manager、Android Keystore）与 better-auth 会话 cookie 在 Tauri / Capacitor 中的保存、过期、清理与跨重启行为。
2. 云连接登录 / 注册 / 现有账号绑定流程；`trustedOrigins` 与自定义壳端 origin（如 `tauri://` / `capacitor://` / localhost）是否需要白名单调整（不能绕过校验）。
3. 本地档案首次启动无后端、无登录的正常路径与离线错误处理；从本地档案连接云账号时的数据上传确认 / 取消 / 回滚。
4. 断开 / 重新连接 / 切换服务端 / 多设备绑定同一云账号的流程；未同步 outbox 提示与数据保留。
5. OIDC 二期绑定与 `user.id` 稳定性的兼容验证；账号禁用 / 删除 / 匿名方案（若立项）的边界测试。
6. 备份 / 导出不含会话凭据；日志按现有脱敏规范处理，不输出 token、密码、会话凭据、任务正文；邮箱按既有脱敏规则处理。

### 16.11 待用户确认的问题（本议题 Q13–Q19）

> 2026-12-31 后续用户已确认按建议默认执行 Q13–Q19；确认记录见 §16.12 与 §17 开头的说明。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q13 | 身份默认模型 | 本地档案默认无账号；云账号严格可选；当前方案 C 不变 | 是否同意本地档案 / 云账号分层；是否接受本地模式无 “账号密码” |
| Q14 | 绑定数量 | 每个本地档案同时一个活跃云绑定（单 origin + 单云账号）；单本地档案已由 §15 Q8 确认；多档案 / 多云账号不纳入 v1 | 是否同时连接多个服务端 / 多云账号 |
| Q15 | 连接 / 合并流程 | 首次连接必须显式确认上传 / 合并；不静默上传；可取消；合并 / 冲突策略后续同步议题细化 | 是否接受“先确认再上传”；对现有云账号已有数据的合并期待 |
| Q16 | 匿名云账号 | 不纳入 v1；本地档案已满足无注册使用；若必须“云同步但不填邮箱”再单独立项 spike | 是否确实需要匿名云账号；是否接受本地档案为默认匿名形态 |
| Q17 | 登录方式 / OIDC | 云连接先复用 better-auth 邮箱 + 密码；OIDC 按 ADR-003 二期绑定 `user.id`；本地档案绑定不随登录方式改变 | 是否接受该顺序；是否需要更早接入 OIDC |
| Q18 | 断开 / 删除语义 | 断开云同步保留本地数据并清会话；删除本地数据为独立危险操作（可先备份）；云账号删除与本地删除互不自动影响 | 是否接受上述语义；未同步 outbox 的提示 / 处理偏好 |
| Q19 | 会话凭据保存 | 壳端安全存储；不写入本地 DB / 备份 / 导出 / 日志；备份恢复后需重新登录 | 是否接受 OS 安全存储方案；是否对离线会话持久化有额外要求 |

### 16.12 下一步

- 本议题收束建议：本地档案默认 + 云账号严格可选 + 单活跃绑定 + 显式确认上传 + 断开保留本地数据 + 凭据仅存壳端安全存储 + 匿名云账号不纳入 v1 + OIDC 按 ADR-003 后续兼容。
- 确认 Q13–Q19 后，下一个设计议题建议为「离线提醒与同步冲突策略」（§13 议题 4 / 5）：本地仅存提醒规则 vs 本地通知红线、全实体 outbox、LWW / 冲突副本、多端离线编辑与共享边界。
- 2026-12-31 后续：用户确认 §16 Q13–Q19 默认方案，选择继续「离线提醒与同步冲突策略」议题，见 §17。

## 17. 设计讨论 4：离线提醒与同步冲突策略（2026-12-31 后续）

> 用户已确认 §16 Q13–Q19 默认方案并进入本议题。以下为未来本地模式 / 云连接模式的提醒与同步冲突设计讨论稿；当前方案 C（服务端提醒 + 任务级离线 outbox）保持不变，不实现代码、不改表 / API / ADR / 需求 / `AGENTS.md`，也不代表未来已获授权。

### 17.1 事实基线与已确认边界

- **提醒现状**：服务端 cron 每分钟调用 `/api/internal/tick`（ADR-005）；物化 `reminders` → `reminder_fires`，条件更新 claim 防重（ADR-006）；Web Push（VAPID）与 `push-all-in-one` 外部通道；`reminder_fires` 记录确认 / 升级 / 重试；`change_log` 记录 reminder 规则变更；服务端 `reminders` 与 `reminder_fires` 按 task / enabled / fire_at 查询。`AGENTS.md` §3 规则 1：**提醒必须服务端算，客户端不跑定时；发送前必须 claim**；立项 §8 约束 1 同义。
- **已确认边界（§14 Q2）**：本地模式仅保存提醒规则、不本地调度、不承诺本地通知；云模式使用服务端精准提醒 / Web Push / 外部通道；若未来要本地 best-effort 通知，需单独授权修订红线与 `AGENTS.md`。
- **同步现状**：服务端 `change_log` 支持 `entity`：`list` / `list_group` / `task` / `step` / `tag` / `reminder`；`pull` 按 cursor + 权限过滤；`push` 的 Zod schema **只接受 `entity: 'task'`**，动作 create / update / delete，`baseVersion` 做任务 LWW；`/api/sync/snapshot` 只返回 lists / tasks / tags；`client_ops` 按 `op_id` 幂等（保留 30 天）；冲突返回 `conflict` + 服务端记录；拒绝分类 forbidden / not_found / invalid / other；`change_log` 默认保留 90 天，cursor 过期返回 410 走 snapshot；SSE `/api/sync/stream` 单实例内存总线，只发信号；客户端每批最多 100 条、outbox 仅 task、24 小时待处理面板、冲突 / 拒绝面板。
- **§15 / §16 已确认前提**：本地 schema 有 `reminders` 规则表（无 `reminder_fires`）；`local_changes` / `outbox` / `sync_state` 预留且备份排除 / 重置；云绑定单活跃 + 显式确认上传；本地核心共享 / AI / MCP / 推送 / 自动多端仅云。

### 17.2 离线提醒策略（默认不本地调度）

| 场景 | 建议行为 | 说明 / 边界 |
| --- | --- | --- |
| 仅本地模式（无云连接） | 可编辑 / 保存提醒规则（若保留提醒编辑入口），**不本地定时、不发送本地通知、不物化 fire、不 claim**；UI 明确提示“本地模式仅保存规则，不会发送提醒；连接云同步后由服务端发送” | 遵守 `AGENTS.md` §3 规则 1 与 §14 Q2 默认；不修改现有 adr / AGENTS；本地模式无投递历史 / 确认 / 升级 / 外部通道 |
| 云连接模式 + 在线 | 本地规则改动经同步上传 → 服务端校验并重新物化 `reminder_fires` → 服务端 cron claim 后投递 Web Push / 外部通道；本地不并行发送 | 保持单一发送者（服务端）避免重复通知；提醒投递记录 / ack / 升级沿用服务端 |
| 云连接模式 + 离线 | 本地可编辑任务 / 提醒规则并进入本地 outbox；**恢复同步前服务端仍按上次已同步规则与任务数据执行**，本地新改动在重连上传并重新物化后生效；UI 明示延迟 | 不承诺离线新改规则立即生效；离线期间可能漏掉未上传的新提醒；离线禁用 / 删除提醒、修改任务在同步生效前，服务端仍可能按旧数据发送通知，UI 需明示；不做本地 fire 绕过 |
| 任务 / 重复规则变更 | 本地修改 due / scheduled / rrule / occurrence 完成按同步顺序上传；服务端 `materializeRemindersForTask` 等逻辑在变更后重算 | 复用同一套 `shared/recurrence` 与现有服务端规则引擎；客户端不维护第二套提醒物化 |
| 本地通知（未来若需要） | **不在本轮 / 默认方案**；需单独授权修订“提醒必须服务端算”与 `AGENTS.md`、新增 ADR，并做平台 spike | 若未来评估：需明确本地 / 云提醒所有权（避免双发）、本地幂等 / claim、Android 精确闹钟与后台限制、Windows 通知 / 后台、不承诺 ±60 秒；不能默认开启或静默添加 |
| 提醒规则 UI（本地模式） | 建议保留编辑入口 + 持久提示“不发通知”，避免用户误以为已设置提醒；若用户认为易误解，也可考虑本地模式隐藏提醒编辑（待 Q20） | 规则数据仍属任务语义，便于未来连接云后直接生效；不因隐藏而丢数据 |

- **时区 / RRULE**：继续使用 UTC ISO 时间文本 + IANA 时区 + 原始 RRULE 串（ADR-013、ADR-009）；本地只存规则字段，服务端物化 / 投递仍复用现有引擎；避免本地与服务端各写一套提醒计算。
- **本地提醒配置边界**：提醒通知渠道（Web Push / 飞书 / 邮箱 / ntfy 等）与 `notification_channels`、`push_subscriptions`、`reminder_fires`、`reminder_test_logs` 不进入本地核心 schema；本地模式 UI 不展示可用的通道发送 / 测试入口（禁用并解释）。

### 17.3 同步范围与实体冲突单元（未来云模式）

| 实体 / 能力 | 本地模式 | 云连接同步（未来设计） | 冲突 / 备注 |
| --- | --- | --- | --- |
| 列表分组 `list_groups` | 本地 CRUD | 同步（需扩展 push schema / service；当前 push 仅 task） | 记录级 LWW + 冲突副本；列表删除 / 分组删除按记录冲突；本地级联顺序由 outbox 顺序保证 |
| 列表 `lists` | 本地 CRUD | 同步；共享列表仍由服务端权限过滤 | 记录级 LWW；列表元数据 / 背景键冲突按记录；共享列表权限变更以服务端为准 |
| 任务 `tasks` | 本地 CRUD | 同步（现有 push 支持 task，扩展字段 / 版本语义） | 记录级 LWW + 冲突副本；删除优先；`version` / `baseVersion` 校验 |
| 步骤 `task_steps` | 本地 CRUD | 同步（需扩展 push / change_log 实体映射） | 步骤记录级 LWW；排序 / 删除冲突保留冲突副本；嵌入任务加载时刷新 |
| 标签 / 任务标签 `tags` / `task_tags` | 本地 CRUD | 同步（需扩展 push） | 标签记录级；任务-标签关联按关联记录操作；删除标签时由服务端 / 本地一致处理 |
| occurrence `task_occurrences` | 本地记录完成 / 跳过 | 作为任务变更或独立操作同步（需在实现设计定稿） | 服务端是完成状态权威；重复完成并发按任务 / occurrence 冲突保留本地副本 |
| 偏好 `preferences` | 本地持久化 | 可选同步（按用户偏好；云模式多端一致） | 记录 / 键级 LWW 或整份偏好后写胜出；冲突不丢本地展示需明确（待同步设计） |
| 提醒规则 `reminders` | 本地只存规则，不调度 | 同步规则；服务端物化 / 投递（不把 fire / 历史反向下发） | 规则 LWW / 冲突副本；离线改动重连后生效；服务端 `reminder_fires` 由服务端重算 |
| 附件 / 背景 / 头像文件 | 本地增强（可选） | 不纳入首版同步；后续单独设计二进制同步 / 对象存储 | 大文件不进 outbox；本地文件路径 / manifest 校验 |
| 共享成员 / 邀请 / 通知 / 审计 | 不可用 | 不进入本地同步数据集；由服务端权限过滤后只下发可读数据 | 共享离线编辑需服务端校验；成员被移除后拒绝并回滚（沿用现有拒绝横幅交互） |
| AI / MCP / Agent / 推送订阅 / 通知通道 | 不可用 | 不本地同步；云模式使用服务端现有 API | 不存在本地 AI / 提醒发送；不把服务端目标当离线能力 |

- **API 扩展提示**：当前 `syncOpSchema.entity` 为 `literal('task')`、`SyncOpResult.result` 仅 TaskDto、`SyncSnapshot` 仅 lists / tasks / tags；未来实现全实体同步必须单独设计 `sync` schema / API v2（或新增端点）并保持现有任务同步契约兼容；本设计不修改 API，也不假设当前服务端已支持列表 / 步骤 / 标签 / 提醒推送。
- **ID 策略**：本地实体生成 UUIDv7；同步时优先保持稳定 ID（现有 task create 支持由 `op.entityId` 指定 id）；对只能服务端生成 ID 的实体需在设计实现阶段定义 `localId ↔ remoteId` 映射表与后续操作重映射；映射属于同步元数据，备份 / 恢复时按 §15 策略处理（不重放 outbox）。

### 17.4 本地 outbox / 同步冲突策略

1. **本地写入与变更记录**：
   - 本地 canonical 事务写入 `lists/tasks/steps/tags/...` 的同时写 `local_changes` / `outbox`（`opId`、entity、action、entityId、baseVersion / baseUpdatedAt、payload / changed fields、createdAt）；同实体连续操作按现有思路合并 / 抵消 / 替换（如 create+update 合并、create+delete 抵消），避免无意义重复。
   - 本地模式不跑同步；云连接且在线时按连接配置触发同步（online 事件 / 可见性 / 手动 / 定时轮询或 SSE 信号）；离线仅累积 outbox 并在 UI 显示待同步数量 / 状态。
   - `opId` 全局唯一（UUIDv7 / random）；服务端 `client_ops` 幂等去重；提交失败按退避重试，超过 24 小时进待处理面板；不静默丢弃，冲突 / 拒绝保留本地副本与原因。
2. **同步循环顺序（建议）**：
   - 步骤 1：鉴权 / 检查云绑定有效；读取 cursor（本地 `sync_state`，按 bindingId 隔离）。
   - 步骤 2：pull 远端变更（cursor / 分页 500）→ 应用到本地时**跳过脏实体**（存在未推送 outbox 的 entityId 不直接覆盖），将远端版本暂存用于冲突比较。
   - 步骤 3：push 本地 outbox（每批最多 100，按本地顺序 / 依赖顺序）→ 处理 applied / duplicate / conflict / rejected。
   - 步骤 4：冲突写入冲突箱（本地 payload + 服务端记录 + 时间）；拒绝按现有语义记录并拉取 snapshot 回滚受影响实体 / 权限；cursor 410 → snapshot 全量重拉（不丢本地未推送 outbox），且 snapshot 写入同样跳过未推送的本地脏实体（或先暂存本地脏行并在 push 结果确认后合并），之后按冲突 / 拒绝规则处理；SSE 仅发信号触发 pull，不可用时轮询。
   - 步骤 5：刷新本地 UI / 计数 / 同步状态；本地模式无此循环。
   - 注：步骤顺序与批处理细节在实现阶段用状态机测试确认；核心底线是**不先覆盖未推送的本地改动**，不因 pull 静默丢失本地脏数据。
3. **冲突解决策略（建议保持 ADR-001：LWW + 冲突副本，不上 CRDT）**：
   - 记录级 LWW：服务端以 `version` / 更新时间判定；客户端携带 `baseVersion`；服务端版本变化返回 `conflict` + 当前服务端记录；删除优先于更新（与服务端现有规则一致）；update 落在已删除记录上可能返回 `rejected`（`not_found`）而非 `conflict`，该场景仍需保留本地改动副本并提示，不按普通校验失败直接丢弃。
   - 客户端保留冲突副本（本地改动 / 服务端记录），UI 可重试（以服务端当前版本为 base 重新入队本地 payload）或丢弃；不静默覆盖任一方；重试后仍冲突继续保留。
   - 字段级自动合并 / CRDT 不在本轮范围（ADR-001）；若未来用户需要“不同设备改不同字段不冲突”，需单独立项评估；当前文档不承诺字段级合并。
   - 共享列表冲突：以服务端权限与记录为准；离线写入若因成员被移除 / 权限降级被 `forbidden` / `not_found` 拒绝，按现有 403 / 404 横幅 + 列表可见性回滚逻辑处理，并保留拒绝说明；不静默丢弃整列表队列。
4. **与备份 / 恢复 / 断开关系**：
   - 本地备份默认排除 `outbox` / `sync_state` / 会话凭据；恢复后不重放旧操作、不自动 push；用户重新连接后如需保留未同步改动，应在恢复前导出 / 记录（§15 / §16）。
   - 断开云同步时停止同步并提示未同步 outbox；重新绑定 / 换服务端前不得自动上传旧 outbox 到错误账号 / 环境。
5. **冲突 / 同步 UI**：复用现有 `layouts/default.vue` 的同步状态、冲突箱、被拒队列、24h 待处理面板与 `useOfflineSync` 串行锁思路；本地模式仅显示本地状态 / 无云同步入口；云模式显示服务端 host / 账号 / 上次同步时间 / 待同步数量 / 冲突与拒绝入口。

### 17.5 验证与 spike 清单（未来授权后）

1. 全实体同步 API 扩展 schema（lists / list_groups / steps / tags / task_tags / occurrences / reminders / preferences）与现有任务同步兼容；`change_log` 实体映射、pull 权限过滤、snapshot 扩展、client_ops 幂等。
2. 本地 outbox 全实体操作、合并 / 抵消 / 顺序依赖、pull 不覆盖脏实体、冲突副本、重试 / 丢弃、拒绝回滚、410 snapshot 保留本地 outbox 且不覆盖本地脏实体。
3. 提醒规则同步 → 服务端物化 / claim / 投递链路；离线编辑规则后重连生效延迟提示；不产生本地重复通知。
4. 共享列表离线编辑与权限撤销（成员移除 / viewer 降级）拒绝恢复；SSE 断连 / 轮询 / 多设备并发。
5. 备份恢复 / 断开重连 / 切换云账号时不重放 outbox、不串账号；同步状态与凭据隔离。
6. 若未来提出本地通知：另行 spike（平台权限 / 后台限制 / 本地调度与幂等 / 不承诺 ±60 秒 / 红线修订），不在本轮默认实现。

### 17.6 待用户确认的问题（本议题 Q20–Q26）

> 2026-12-31 后续用户已确认按建议默认执行 Q20–Q26；确认记录见 §17.7 与 §18 开头的说明。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q20 | 本地模式提醒编辑 UI | 允许编辑规则并显著提示“仅保存规则、不发送通知；连接云同步后生效” | 是否接受“可编辑 + 提示”，还是本地模式隐藏提醒编辑入口 |
| Q21 | 同步实体范围 | 全本地核心实体（列表 / 分组 / 任务 / 步骤 / 标签 / 任务标签 / occurrence / 偏好 / 提醒规则）；附件首版不同步；共享 / AI / 推送不进入本地同步数据集 | 是否同意该范围；附件同步是否另行后置 |
| Q22 | 冲突策略 | 记录级 LWW + 冲突副本 + 用户重试 / 丢弃；删除优先；不上 CRDT / 字段级自动合并 | 是否接受 LWW 记录级策略；是否需要未来字段级合并另立项 |
| Q23 | outbox / 同步循环 | 全实体 outbox + opId / baseVersion；pull 不覆盖脏实体；push 每批 100；退避重试 / 24h 面板；410 snapshot 保留本地 outbox 且不覆盖本地脏实体 | 是否接受该循环与不静默丢改动原则 |
| Q24 | 共享列表离线编辑 | 允许离线编辑并依赖服务端权限校验 + 403 / 404 拒绝回滚（沿用现有交互） | 是否允许共享列表离线编辑；还是仅允许其在线编辑 |
| Q25 | 云模式离线提醒规则 | 离线可改规则但不本地发送；重连上传后服务端生效；离线新规则可能漏通知，离线禁用 / 改时在同步生效前服务端仍可能按旧规则发送，UI 明示 | 是否接受离线规则改动延迟生效及旧规则通知窗口 |
| Q26 | 同步冲突 UI | 复用现有同步状态 / 冲突箱 / 拒绝横幅 / 24h 待处理面板，并区分本地模式 / 云连接模式 | 是否接受沿用现有 UI 模式；是否需要额外冲突对比视图 |

### 17.7 下一步

- 本议题收束建议：本地只存提醒规则、不本地调度（保持红线）；云模式由服务端物化 / claim / 投递；全本地核心实体 outbox + 记录级 LWW / 冲突副本 + 不覆盖脏数据 + 410 snapshot 保留 outbox 且不覆盖脏实体；共享列表离线编辑由服务端校验并回滚；附件同步首版后置。
- 确认 Q20–Q26 后，剩余设计议题建议为「客户端壳层与分发」与「迁移与回滚」：PWA / Tauri / Capacitor / Electron 选型、本地 SQLite 插件 / 通知 / 存储 spike、Windows / Android 签名与发布、现有服务端导出到本地及云连接迁移路径。
- 2026-12-31 后续：用户确认 §17 Q20–Q26 默认方案，选择继续「客户端壳层与迁移回滚」议题，见 §18。

## 18. 设计讨论 5：客户端壳层、分发与迁移回滚（2026-12-31 后续）

> 用户已确认 §17 Q20–Q26 默认方案并进入本议题。以下为未来客户端壳层与迁移 / 回滚的设计讨论稿；当前方案 C 维持在线不变，不实现代码、不改依赖 / 构建 / CI / 配置 / ADR / 需求 / `AGENTS.md`，不创建阶段、不调整 K5 / K6 / K7 / K4 排期、不 push / 发布。

### 18.1 事实基线与已确认前提

- 当前唯一客户端是 Nuxt 4 PWA：`@vite-pwa/nuxt` manifest `display: standalone`；无 Tauri / Capacitor / Electron 依赖；Nuxt SSR + Nitro 服务端同进程；壳层评估（`docs/design/09-shell-evaluation.md`，2026-12-07）结论为延后，旧估算 Tauri 首次接入 8–12 人日、Capacitor 10–15 人日（只覆盖壳与发布基线，不含本地数据层）。
- 已确认前提：当前方案 C 保持在线；未来本地模式用原生 SQLite 主库、PWA 保持在线不做本地主库；本地档案无强制账号、可选云账号绑定；本地模式仅存提醒规则不本地发送；同步采用全本地核心实体 outbox / 记录级 LWW + 冲突副本（未来 API v2）；附件首版不同步。
- 本议题只讨论「未来 Linux/Windows/Android 客户端如何打包发布」与「数据如何从现有在线 / 本地之间迁移、失败如何回滚」；当前不启动实现、不申请签名 / 商店 / 发布凭据、不读 `.env` / 密钥。

### 18.2 壳层选型与阶段建议

| 方案 | 当前方案 C（在线）适用性 | 未来本地模式适用性 | 复用与改造 | 主要风险 / 成本 | 建议 |
| --- | --- | --- | --- | --- | --- |
| **PWA（现状）** | 直接可用；已可安装到 Windows / Android 主屏 | 不满足原生本地 SQLite / 文件系统 / 安装包需求 | 100% 复用现有 UI；无壳改造 | 离线受浏览器存储限制；无安装包 / 原生文件访问 | **当前继续保留为 Web / 在线入口**；无需为方案 C 先做壳 |
| **Tauri 2** | 可包裹已部署 HTTPS 站点或静态 SPA；托盘 / 系统通知 / 更新按需 | 优先候选：原生 SQLite / 文件 / OS keychain / 备份路径；可加载客户端 SPA | 复用 Vue / caomei-ui / shared；需静态 / SPA 前端 + 本地 repository；不能直接跑 Nitro SSR | Rust 工具链、Windows/Android 插件与 WebView 差异、签名 / 更新密钥；旧评估桌面 8–12 人日，Android 需额外 spike | **未来本地模式双端首选候选**（Windows + Android，需 P0 spike 确认 Android 构建 / SQLite / 加密插件） |
| **Capacitor** | 可包裹在线 PWA（Android 为主） | Android 端稳妥备选：WebView + SQLite / 文件 / 通知插件；复用静态 SPA | 复用 Vue / caomei-ui / shared；不能直接跑 Nitro；Windows 非官方一等 | Android 构建 / 签名 / 商店审核 / 插件兼容；需要单独 Android 工程 | 若 Tauri Android 风险高：**Capacitor Android + Tauri Windows 双壳**或先做 Android 单壳 |
| **Electron** | Windows 桌面可直接包裹在线页面，或内嵌 Nitro sidecar 复用服务端 | 仅 Windows 桌面；无官方 Android | 可最大化复用 Node / Nitro / better-sqlite3（sidecar） | Chromium + Node 体积 / 内存 / 安全更新面大；无 Android；仍需处理本地数据 / 账号设计 | **仅 Windows 备选**（若必须最快复用 Nitro sidecar）；不作为 Windows + Android 双端方案 |
| **PWA + 在线壳（仅方案 C 过渡）** | 若用户想先有 Windows / Android 安装包但保持在线：Tauri / Capacitor 仅加载 HTTPS 部署 URL（仍依赖后端 / 账号） | 不是本地模式 | 几乎不改造 UI，仅壳与发布 | 仍要求服务端 / 登录；不解决离线开箱即用；价值有限 | 仅在用户明确要“在线客户端安装包”时另行授权，不自动启动 |

- **建议**：当前方案 C **只保留 PWA，不先做壳**（与既有壳层评估一致）；未来本地模式确认后，先做 P0 平台 spike：**Tauri 2 优先验证 Windows + Android**；若 Android 插件 / SQLCipher / 构建链路不满足，退回 **Tauri Windows + Capacitor Android** 双壳（接受双壳维护）或先交付 Android 单端；Electron 仅在 Windows 优先且复用 Nitro sidecar 必要时考虑。
- **前端形态**：壳内不要直接跑 Nuxt SSR / Nitro；未来本地模式应构建静态 / SPA 前端 + 本地 repository / adapter（替换 `useRequestFetch` 服务端调用），云连接模式再通过 HTTP 调用现有服务端；`shared` 纯逻辑与 `caomei-ui` 可复用。
- **系统集成边界**：默认不启用托盘 / 开机自启 / 系统级全局热键（ADR-020 保持不变；若未来需要另立 ADR）；本地模式默认不启用本地通知（§14 Q2 / §17）；文件选择 / 导出 / 备份使用系统安全文件选择器或受控目录，不申请无关权限。

### 18.3 发布、签名与更新渠道

| 平台 | 构建 / 产物 | 签名与更新 | 发布渠道 | 关键约束 / 待确认 |
| --- | --- | --- | --- | --- |
| Windows | Tauri MSI / NSIS（或 Electron 安装包） | 代码签名证书（EV / OV 由用户决定）、更新签名密钥、回滚旧版本安装包 | 官网 / GitHub Releases / winget / 商店可选 | 签名密钥与更新密钥由用户持有；WebView2 依赖；不承诺绕过 SmartScreen 警告 |
| Android | Tauri / Capacitor APK / AAB | Keystore 签名、Play App Signing（若上架）、自建更新 / 侧载 | Google Play / 侧载 / F-Droid 可选 | min / target SDK、64 位、后台与权限限制；本地模式默认无后台调度 / 无通知；上架审核需用户决定 |
| PWA | 现有 Nuxt 在线部署 | HTTPS 证书 / 部署发布；无应用商店签名 | 现有 Web 域名 | 保持方案 C 现网不变；不因未来本地模式修改现有部署 |
| 发布 CI | 当前只有 Linux Docker 发布链；需新增 Windows / Android runner 与签名 secrets | 签名 / 上传凭据只走 CI secrets，不写入仓库 / 日志 | 独立 workflow（需用户授权后创建） | 不自动发布 / 不自动 push / 不读真实密钥；发布前需用户确认 |

- **版本与回滚**：壳版本、本地 schema 版本、备份 manifest 版本独立记录；应用升级前自动本地备份（§15 Q9）；升级失败或迁移失败保留旧版本与备份；新版本 schema 不兼容旧版本时拒绝降级 / 提示恢复旧备份；安装包保留上一版本以支持人工回退。
- **成本基线**：壳与签名 / 更新基础沿用旧壳层评估 8–12 / 10–15 人日；本地模式新增本地数据层 / 测试 / 迁移（见 §8 方案 B（P0–P4）合计 36–76 人日，其中 P1–P4 为 34–72 人日）；迁移与回滚增量建议另估约 2–5 人日（不含附件迁移与扩展导出 v2，需未来 spike / 设计细化），不得用旧包壳估算替代整体成本。

### 18.4 迁移与回滚设计

#### 18.4.1 路径 A：现有服务端数据 → 未来本地模式（导出 / 导入）

- **现状导出能力**：现有 `GET /api/export/json`（`buildJsonExport`）只包含本人拥有的 lists / groups / tasks（含 steps / tags）/ tags，`version: 1`；默认只导出本人拥有的列表，不包含他人共享列表；不包含提醒规则、用户偏好、occurrence 历史、附件 / 背景 / 头像文件、AI 产物 / 共享成员 / 审计等。ICS 是只读副本，覆盖可见列表（含共享列表）的任务 / 日历与启用提醒的 VALARM，但不含提醒规则实体全量、偏好、附件等，不能替代 JSON 备份 / 导入。导入 `POST /api/import/json` 在 ID 冲突时拒绝，`replace=true` 会删除当前用户列表 / 分组 / 标签（危险）。
- **建议迁移流程（用户显式触发）**：
  1. **前置备份**：服务端按既有 M11 / `db:backup` 备份；本地迁移前先创建本地自动备份；两边保留原数据，不做自动删除。
  2. **导出**：服务端导出 JSON（未来可提供扩展导出 v2 以包含提醒规则、偏好、occurrence、背景 / 头像引用等；v1 缺口必须逐项告知）；附件 / 背景 / 头像文件如需迁移应单独列出清单（可选附件包），首版不做静默遗漏。
  3. **预览 / 校验**：本地读取导出包，检查 `app` / `version` / 必填结构 / ID 与引用完整性 / 重复 ID / 不支持版本；显示将导入的 lists / groups / tasks / steps / tags 计数与将跳过的内容（共享列表、AI / 共享 / 附件 / 提醒 / 偏好等）。
  4. **导入**：优先保留原 UUIDv7 ID（便于未来再连接云同步）；目标本地 DB 冲突时默认拒绝覆盖，提供“跳过冲突 / 生成新 ID / 取消”选项（不做静默覆盖）；保留 `createdAt / updatedAt / due / scheduled / rrule / myDayOn / occurrence` 等语义与 UTC / IANA 时区；assignee 若为 agent / 其他用户，本地无此能力，需在预览中说明降级 / 丢弃 / 保留原字段策略。
  5. **校验**：导入后按表计数与抽样内容核对；重复导入保持幂等（按记录 ID + 指纹跳过 unchanged / 更新变化项，不产生副本）；记录迁移摘要（不含任务正文），供用户核对。
  6. **回滚**：本地保留迁移前备份，失败或用户反悔可恢复 `local.sqlite` + 备份集；服务端原数据不动；不自动上传 / 不自动删除源端。
- **明确不迁移**：共享列表（他人所有者）、共享成员 / 邀请 / 通知、AI / agent / MCP / 产物、推送订阅 / 通知通道、审计日志、服务端账号 / 会话；这些功能在本地模式不可用（§14），迁移前用户需确认接受能力降级。
- **当前方案 C 不变**：上述只是未来本地模式迁移设计；当前不提供“一键迁移到本地”按钮、不修改现有导入导出 API / 行为。

#### 18.4.2 路径 B：本地模式 → 云连接模式（显式上传 / 合并）

- 采用 §16 的显式连接流程：登录 / 创建云账号 → 展示将上传数据范围与合并提示 → 用户确认后才开始；可取消且不上传。
- 目标账号为空或已有数据：
  - 默认支持“把本地档案导入到云账号”（可复用未来服务端导入 / 同步扩展，或创建新云账号 / 新空账号后再上传）；**不默认使用服务端 `replace=true` 清空现有云端数据**。
  - 若云端已有数据需要合并：必须预览冲突 / 选择保留策略（如按记录 LWW + 冲突副本 / 跳过已存在 ID / 新建副本），不能静默覆盖；具体合并策略与同步设计一致。
- 失败 / 回滚：本地数据始终保留；云上传失败可重试 / 取消 / 断开；断开云同步不删本地；云侧已有数据在合并前应先备份；回滚以本地备份 + 云端备份为准，不做不可逆批量删除。

#### 18.4.3 路径 C：本地 ↔ 本地 / 备份恢复与模式回退

- 本地备份 / 恢复按 §15：校验 manifest / schema / 路径限制、临时目录组装、保留旧数据 `.bak-*`、失败回滚；恢复后不自动上传 / 不重放 outbox。
- 用户可从云连接模式断开回到仅本地（保留本地数据，§16）；不自动删除云端数据；不自动把云端后续变更拉回。
- 若应用降级 / schema 不兼容：拒绝打开更高版本 schema，提示恢复匹配备份或升级应用；不得自动重建空库；旧安装包 / 备份由用户保留。

### 18.5 迁移验收与验证清单（未来授权后）

1. 导出 / 导入 schema 版本、字段与引用校验；计数一致（lists / groups / tasks / steps / tags / 可支持扩展项）；重复导入幂等；冲突 ID 策略可复现；不支持版本 fail-closed。
2. 提醒规则 / 偏好 / occurrence / 附件等缺口在预览中明确列出，不静默丢失；扩展导出 v2 若立项需重新验收。
3. 导入失败 / 中断 / 磁盘满 / 备份损坏 → 原数据不变、可回滚；迁移前备份自动生成并校验。
4. 本地 → 云连接显式确认、取消不上传、目标已有数据不静默覆盖；断开 / 回滚后本地数据完整。
5. 壳层安装 / 升级 / 卸载数据保留 / 降级拒绝；Windows / Android 签名 / 更新回滚与旧安装包可恢复；CI 构建产物冒烟（实际产物运行，不只构建通过）。
6. 当前方案 C 在线 PWA / 服务端 / M11 备份完全不受影响；不自动迁移任何现有用户数据。

### 18.6 待用户确认的问题（本议题 Q27–Q32）

> 2026-12-31 后续用户已确认按建议默认执行 Q27–Q32，设计讨论阶段已收束（仅设计）；确认记录见 §18.7 与 §19。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q27 | 壳层路线 | 当前方案 C 保留 PWA 不做壳；未来本地模式先 spike Tauri 2（Windows + Android），Android 风险高则 Tauri Windows + Capacitor Android；Electron 仅 Windows 备选 | 是否接受该顺序；是否希望现在为在线方案 C 先做安装包壳 |
| Q28 | 前端形态 | 壳内静态 / SPA + 本地 repository，不直接运行 Nuxt SSR / Nitro；复用 Vue / caomei-ui / shared | 是否同意该架构边界；是否接受未来改造客户端渲染 / 本地 adapter |
| Q29 | 分发与签名 | Windows 签名安装包 + 更新签名；Android APK / AAB 签名；渠道后续决定；CI secrets 不落户仓库 | 渠道偏好（官网 / GitHub / Play / 侧载 / F-Droid）；签名证书与发布凭据由谁持有；是否接受代码签名成本 |
| Q30 | 服务端 → 本地迁移 | 显式导出 / 预览 / 导入；保留 UUIDv7、冲突默认拒绝覆盖；迁移前双侧备份；共享 / AI / MCP / 提醒 / 偏好 / 附件缺口明示；不做自动迁移 | 是否接受该迁移范围与缺口提示；是否需要扩展导出 v2 纳入提醒 / 偏好 / occurrence / 附件 |
| Q31 | 本地 → 云连接迁移 | 显式连接确认 + 预览；不默认 replace 清空云端；已有数据合并需确认 / 保留冲突；断开保留本地 | 是否接受不默认覆盖云端；合并策略是否沿用 LWW + 冲突副本 |
| Q32 | 回滚 / 版本兼容 | 升级 / 迁移前备份；保留 `.bak` / 旧安装包；拒绝高版本 schema 降级；恢复不自动上传 / 不重放 outbox；自动定期备份已在 §15 Q9 确认 | 是否接受该回滚语义；是否在 §15 Q9 已确认备份策略上增加“升级前强制备份”，以及升级前备份失败时是否阻断升级 |

### 18.7 下一步

- 本议题收束建议：当前方案 C 保留 PWA 不做壳；未来本地模式先 P0 平台 spike 再确定 Tauri / Capacitor 组合；壳内静态 SPA + 本地 repository；Windows / Android 签名发布后续授权；迁移只做用户显式导出 / 导入与云连接确认，缺口明示、双侧备份、默认拒绝覆盖、不回滚自动化丢失数据。
- 确认 Q27–Q32 后，设计讨论阶段可收束为「设计草案汇总 + 后续是否进入 P0 架构 / 平台 spike 的授权决策」；本轮仍不改实现 / ADR / 需求 / `AGENTS.md`、不创建阶段。
- 2026-12-31 后续：用户确认 §18 Q27–Q32 默认方案并选择**收束设计讨论（保持仅设计）**；收束摘要见 §19。

## 19. 设计讨论收束摘要（2026-12-31 后续）

> 用户已确认 §14 Q1–Q6、§15 Q7–Q12、§16 Q13–Q19、§17 Q20–Q26、§18 Q27–Q32 的全部建议默认方案，并要求**收束设计讨论、保持仅设计**。本节汇总已确认的设计边界与当前禁止事项；不代表任何实现、阶段、ADR 或需求变更已获授权。

### 19.1 已确认的设计要点

| 议题 | 已确认要点 |
| --- | --- |
| 总体方向（§13） | **方案 C 维持在线**作为当前基线；本地优先 / 本地离线优先先做设计，不迁移、不实现；未来是否进入 P0 需用户另行授权 |
| 目标与能力边界（§14） | 当前在线（方案 C）/ 未来本地模式 / 未来云连接模式分层；本地核心（必须）含本地档案、列表 / 分组、任务、步骤、标签、我的一天、智能清单、搜索、快速添加、重复 / 日历、回收站、偏好 / 主题 / i18n / 快捷键、JSON / Markdown / ICS 导出导入、本地备份恢复；本地增强（可选）含附件、静态加密、本地通知（仅保留为未来专项，需另行授权修订红线，见 §17 / §19.2）；共享 / AI / MCP（依赖 K5）/ 服务端提醒 / 推送 / 自动多端仅云；本地提醒仅存规则不承诺本地通知；本地多端仅手动导出 / 导入；不可用能力禁用并解释 |
| 本地存储 / 备份 / 加密（§15） | Shell 本地模式原生 SQLite 主库、PWA 保持方案 C 在线；单本地档案、独立本地 schema、UUIDv7 / UTC ISO、前向 migration；SQLite 安全快照 / `VACUUM INTO` + manifest 备份、不裸拷 WAL、恢复校验 / `.bak` / 失败回滚 / 路径防护；备份默认排除 `local_changes` / `outbox` / `sync_state` / 会话凭据；默认依赖 OS 加密，应用层加密为本地增强可选、无 escrow、备份同步加密、明文导出提示、本地静态加密不等同 E2EE |
| 身份与账号绑定（§16） | 本地档案默认、云账号严格可选；单本地档案单活跃云绑定（单 origin + 单云账号）；连接云同步显式确认上传 / 合并、不静默上传；断开清除会话凭据并保留本地数据；删除本地数据独立危险操作；匿名云账号不纳入 v1；先邮箱密码后 OIDC（ADR-003 稳定 `user.id`）；会话凭据仅壳端安全存储、不写本地 DB / 备份 / 导出 / 日志 |
| 离线提醒 / 同步冲突（§17） | 保持“提醒必须服务端算、发送前 claim”红线；本地仅存规则不调度 / 不通知；云模式服务端物化 / claim / 投递；离线规则改动重连生效并明示旧规则窗口；同步覆盖全本地核心实体、附件首版不同步；记录级 LWW + 冲突副本 + 删除优先（不上 CRDT）；pull / 410 snapshot 不覆盖本地脏实体并保留 outbox；共享列表离线编辑由服务端校验回滚；复用现有同步 UI |
| 壳层与迁移回滚（§18） | 当前方案 C 保留 PWA 不做壳；未来本地模式先 P0 spike Tauri 2（Windows + Android，备选 Tauri Windows + Capacitor Android；Electron 仅 Windows 备选）；壳内静态 SPA + 本地 repository；Windows / Android 签名分发后续决定、CI secrets 不落库；服务端 → 本地显式导出 / 预览 / 导入、缺口明示、不自动迁移；本地 → 云连接不默认 replace；升级 / 迁移前备份、拒绝高版本 schema 降级、恢复不自动上传 / 不重放 outbox |

### 19.2 当前状态与边界（设计讨论已收束）

- **当前实现路线不变**：方案 C 在线模式（Nuxt 4 PWA + Nitro 服务端 + better-auth 账号 + 服务端提醒 / 同步 / 备份）保持现状；既有 K5 / K6 / K7 / K4 排期与 2026-12-31 规划草案 §8 不因本设计讨论改变。
- **未授权事项**：不实现任何本地模式 / 云连接模式 / 壳层 / 迁移代码；不新增依赖 / 构建 / CI / 配置 / 数据库表 / API；不修改 ADR / 需求 / 架构正文 / `AGENTS.md`；不创建阶段、不写 `todo.md` 当前阶段；不 push / 发布。
- **Backlog 状态**：B48–B50 状态为「设计讨论已收束（未排期）」且未授权，不自动进入当前阶段或排期。
- **2026-12-31 补充评估**：用户提出在线 / 离线可为两种形态或独立产品（方案 D）；已新增 §20 对比与 P0 可行性评估。用户后续选定 D 为未来首选候选、当前继续方案 C（在线）；§21 记录该决定并深化 P0-D 架构 / 平台可行性设计；不改变当前方案 C 在线基线与仅设计边界，P0-D 执行与实现仍未授权。
- **未来重新开启条件**：用户明确授权 P0 架构 / ADR 与平台 spike（含容量与目标设备）后，才按项目规划流程登记阶段并实施；届时需按实际 spike 结果回填估算、平台 / 签名方案、同步 API v2 设计、迁移扩展导出（提醒 / 偏好 / occurrence / 附件）等未定项。
- **仍然悬置的未来专项**（未授权，不在本轮实现）：本地通知红线修订与 `AGENTS.md` 修改、匿名云账号（better-auth anonymous / guest 评估）、附件 / 背景 / 头像本地化与同步、导出 v2、商店 / 签名 / 自动更新凭据、SQLCipher / 壳插件 / 安全存储实测。

### 19.3 参考入口

- 设计与评估依据：[§1–§12](#1-结论摘要)（现状盘点与方案评估）、[§13](#13-用户反馈与暂定方向2026-12-31-后续)（暂定方向）、[§14](#14-设计讨论-1目标与能力边界2026-12-31-后续)（目标边界）、[§15](#15-设计讨论-2本地存储备份与加密2026-12-31-后续)（存储 / 备份 / 加密）、[§16](#16-设计讨论-3身份与账号绑定2026-12-31-后续)（身份 / 账号）、[§17](#17-设计讨论-4离线提醒与同步冲突策略2026-12-31-后续)（提醒 / 同步）、[§18](#18-设计讨论-5客户端壳层分发与迁移回滚2026-12-31-后续)（壳层 / 迁移回滚）。
- 规划载体：[Backlog](../backlog.md) · [当前阶段待办](../todo.md) · [阶段索引](../roadmap.md) · [2026-12-31 全轨道规划](2026-12-31-next-stage-planning.md)。
- 当前仍无进行中阶段；设计讨论收束不等于实现授权。

## 20. 补充评估：在线 / 离线拆分为两种形态或独立产品（方案 D，2026-12-31 后续）

> 用户补充：`caomei-todo` 未必要是同一个产品——若形态不兼容，服务端在线版与离线本地版可以是两种形态 / 两个产品，两种方式都可使用即可，不必强行统一。本节将「方案 D：在线 / 离线拆分为独立形态」作为独立方案与 A / B / C 一同对比，并给出 P0 架构与平台可行性评估与待拍板点；仅评估 / 设计，不实施运行代码、不创建阶段、不改 `AGENTS.md`、不 push / 发布。当前方案 C 维持在线不变；§14–§18 已确认的本地模式设计继续作为离线产品（或 B 的本地模式）的设计基础，不因本节自动替换。

### 20.1 方案 D 定义

| 组成 | 在线产品（沿用现有方案 C） | 离线产品（独立本地应用） |
| --- | --- | --- |
| 形态 | 现有 Nuxt 4 PWA + Nitro 服务端 + Docker / HTTPS 部署；可继续评估后续壳层 | 独立桌面 / 手机应用（Windows / Android，按 §18 P0 spike 决定 Tauri 2 / Capacitor 等）；不需要服务端 |
| 账号 | 现有 better-auth 邮箱 / 密码（二期 OIDC）；云数据归属 `user.id` | 本地档案（§16 LocalProfile）；无邮箱 / 密码 / 服务端注册 |
| 数据 | 服务端 SQLite / 文件 + change_log / 共享 / agent / 推送等全量 | 独立本地 SQLite + 独立本地 schema（§15）；备份 / 导出在本地 |
| 能力 | 共享、AI / MCP、服务端提醒、Web Push、附件、导入导出、管理 CLI 等全部现有 / 规划能力 | 本地核心任务管理、本地导出 / 备份、可选本地附件 / 加密；无共享 / AI / MCP / 服务端提醒 / 推送 / 自动多端 |
| 两者关系 | **两个产品可独立安装 / 使用；不共享账号、不要求实时同步** | 通过显式文件导出 / 导入桥接（JSON / Markdown / ICS，未来导出 v2）；数据不自动互通 |

- **与 A / B / C 的区别**：
  - **A（纯本地离线优先）**：只做本地产品形态（不把在线产品作为解决方案的一部分）；本文评估其能力/成本，但产品组合上不如 D 保留在线产品。
  - **B（本地优先 + 可选云同步）**：同一应用内双模式，本地档案可绑定云账号并双向同步；架构/冲突/账号绑定复杂度最高。
  - **C（维持在线 + 壳）**：只有在线产品，离线只是缓存 / Dexie；不满足开箱离线产品诉求。
  - **D（两形态 / 两产品）**：在线产品保持方案 C 不动；另做独立离线产品；两产品各自简单，通过文件桥接；不追求无缝同步或统一账号。
- **D 的产品边界**：离线产品默认不提供「连接云同步」；若未来要同步，属于另行立项（转为 B 或新增同步产品），不在 D 默认范围。在线产品也不因离线产品存在而改变现有功能 / 部署 / 备份。

### 20.2 A / B / C / D 对比（代码复用、数据模型、迁移、维护成本、体验、发布）

| 维度 | A 纯本地 | B 本地优先 + 可选云同步 | C 维持在线 + 壳 | **D 在线 / 离线两产品** |
| --- | --- | --- | --- | --- |
| **代码复用** | 复用 `shared` 纯逻辑与 caomei-ui；UI 需本地 adapter / 部分改造；服务端代码不复用 | 复用 `shared` + UI；同一应用维护本地 / 云端双模式、repo 适配、同步 / 账号绑定；服务端 API 部分复用为云端 | 最高：现有 UI / SSR / API / 服务端全部复用；只加壳与少量离线增强 | **在线产品 100% 保持现状；离线产品可复用 62 个 `shared` 纯逻辑文件、caomei-ui、i18n 文案；UI 部分耦合需抽取或复制；服务端 112 个 API / Nitro / TypeORM / better-auth 完全不复用于离线产品** |
| **UI 复用现状（只读测算）** | 24 个组件中 15 个含 fetch / auth 或使用 API 相关 composable；19 个 composable 中 10 个含 fetch；页面 / 组件 / composable / layout 共 25 文件直接依赖服务端调用 | 同 A，并需统一双模式 UI 与云端状态 | 无需改造 UI | 离线产品不能直接照搬现有页面组件：`add-task-row`、`task-detail-view`、`task-create-view`、`calendar-view` 等均耦合 API / composable；需抽出 API 无关的展示组件或复制部分组件（P0 测算成本） |
| **数据模型** | 本地独立 SQLite schema；与在线 schema 分离 | 本地 schema + 云端 schema + 同步适配 / 映射；易漂移、需双向约束 | 服务端模型不变；客户端 Dexie 缓存仅是子集 | **两套完全独立的模型与版本**：在线服务端 schema 继续演进；离线产品独立本地 schema；仅共享类型 / 校验 / 导出协议包与 `schemaVersion`；无双向同步映射，耦合最低但一致性依赖导出契约 |
| **迁移 / 数据交换** | 本地导入导出；无云 | 本地 ↔ 云上传 / 合并 / 冲突 / 回滚；完整同步链路 | 不解决跨产品迁移；仅现有导出 / 导入 | **仅手动文件导出 / 导入桥接**：在线 JSON export v1（未来 v2）/ ICS / Markdown → 离线导入预览 / 校验 / 缺口明示；离线导出 → 在线导入（默认不 replace）；无实时同步、无自动冲突合并；共享 / AI / MCP / 提醒 / 偏好 / 附件的迁移缺口需明示 |
| **维护成本** | 单一产品，长期成本最低；但放弃在线产品 | **最高**：双模式分支、同步协议 v2、冲突 / 账号绑定 / 租户兼容 / 端到端测试，跨端回归面最大 | 最低：现有产品 + 壳；服务端维护不变 | **双产品维护**：在线产品维持现有（M0–M11 成果不变）；离线产品新增独立代码 / 依赖 / 版本 / CI / 签名 / 发布；共享包版本升级需两产品适配；UI 若复制则每次改版双改，若抽包则需版本 / 测试治理；**高于 A/C、通常低于 B 的同步复杂度但多产品持续成本需用户接受** |
| **体验** | 开箱离线、单机简单；无共享 / AI / 云同步 | 单应用最连贯：本地默认 + 按需启用云端，但模式切换 / 冲突 / 账号概念多 | 现有在线体验完整；首次使用仍需服务端 / 账号，离线弱 | **两个产品各自清晰、互不拖累**；但用户需安装两个应用 / 理解两个产品边界、数据不自动互通、需手动导出导入；品牌 / 命名 / 引导需明确避免混淆 |
| **发布 / 分发** | 1 个离线应用（PWA / Tauri / Capacitor） | 1 个客户端 + 可选云服务端 | 现有在线部署 + 可选壳 | **两条独立发布线**：在线 PWA / Docker 按现有节奏；离线应用单独 Windows / Android 签名、安装包 / 商店 / 更新；两产品独立版本号 / 兼容矩阵（共享包版本对齐）；发布成本高于单产品 |
| **安全 / 隐私** | 本地数据本地管理；无服务端攻击面 | 本地 + 可选云；双路径安全 / 凭据 / 隐私边界更多 | 依赖现有服务端安全与账号边界 | 在线保持现有安全模型；离线无服务端账号 / 租户 / 远程攻击面；两产品间无凭据共享，文件导出 / 导入是唯一数据边界（明文导出需提示）；风险更集中可控 |
| **适用** | 单人纯本地、不需要在线产品 | 需要同一应用内本地与云无缝协作 | 现有自托管 / 托管在线用户 | **在线与离线用户群 / 场景差异明显、接受两个产品、不要求自动同步**；当前方案 C 不变，离线作为独立产品后续另立项 |

### 20.3 P0 架构与平台可行性评估（方案 D 视角）

#### 20.3.1 架构可行性结论

- **可行，但不是“零成本双产品”**：在线产品（Nuxt SSR + Nitro + better-auth + 服务端 SQLite / 文件）可完全保持不变，不受离线产品影响；离线产品作为独立客户端使用同样的 Vue / caomei-ui / `shared` 纯逻辑与本地 SQLite，架构上比 B 的“同一应用双模式 + 双向云同步”更简单、更少侵入。
- **复用分层**（只读测算，2026-12-31）：
  - **高复用（纯领域 / 契约）**：`shared/` 62 个文件中的纯类型 / 校验 / 逻辑（`shared/types`、`shared/validation`、`shared/recurrence`、`shared/ics/parse.ts`、`shared/quick-add`、`shared/calendar/grid.ts`、`shared/utils/*`、`shared/i18n` 等）；`caomei-ui 1.9.1`；i18n 文案 / 主题 token。
  - **部分复用（UI）**：`components/` 24 个中 15 个直接 fetch / auth 或使用 API 相关 composable；`composables/` 19 个中 10 个含 fetch；主要业务页面以 SSR / API 为入口（登录、列表、任务详情、日历、设置等），部分入口页通过跳转 / 子组件 / 静态内容间接使用。离线产品不能直接复制根 Nuxt 应用；需要抽取“纯展示 / 输入组件 + 本地 repository”或复制改造关键页面（`add-task-row`、`task-list-item` / `task-row`、`task-detail-view`、`task-create-view`、`calendar-view`、`smart-task-list-page` 等），P0 必须先量化这一成本。
  - **不复用**：`server/api` 112 个处理器 + `server/routes/mcp.ts`、Nitro SSR、TypeORM、better-auth、服务端 SQLite / 文件存储、共享 / AI / MCP / 推送 / 审计。离线产品需独立本地 schema / migration / 备份 / 壳（可直接沿用 §15–§18 设计）。
- **仓库与包边界（需 P0 决定）**：
  1. **同仓独立应用（推荐先验证）**：在现有仓库内增加独立应用目录（如 `packages/local-app` 或独立 workspace），先抽取 `shared` 纯逻辑为 workspace 包 / 共享模块供在线与离线共同引用；**尽量不改动根 Nuxt 在线应用的目录结构与路由 / 构建**。风险：当前 `pnpm-workspace.yaml` 以根 `.` 为在线应用，抽取共享包可能触及在线 import 别名 / 构建配置，需 P0 验证最小化改造。
  2. **同仓复制 UI 组件到离线应用**：初期不强行抽 UI 共享包，复制必要组件并改为本地 repository 绑定；上线快但双改维护成本高；P0 用代表性组件（任务行 / 详情 / 创建 / 日历）测算复制与抽包成本。
  3. **独立仓库 / 独立产品**：完全解耦、发布独立；但共享类型 / 导出契约 / 更新同步靠 npm 包或手动同步，版本漂移风险高，维护成本更大；仅在用户希望独立品牌 / 独立团队时考虑。
- **共享内容的最小边界建议**：P0 先冻结并验证一个**无运行环境依赖的共享契约包**（types / validation / recurrence / quick-add / ICS / export schema + DTO 版本），UI 组件包根据 P0 结果决定复制或抽取；不要为了 D 把当前在线 Nuxt 应用迁移为 monorepo 应用目录，除非后续明确批准重构。
- **品牌 / 产品边界**：D 需要明确是两个产品名（如在线版 / 离线版）还是同一品牌两个形态；UI 必须明确标注「数据不自动同步」「导出 / 导入方式」，避免用户误以为登录同一账号即可跨产品同步。品牌命名 / 域名 / 安装包名称待用户决定（Q36）。

#### 20.3.2 数据模型与迁移可行性

- 两个产品各自使用独立 schema（在线 25 migrations / 服务端表；离线按 §15 本地 schema），**不要求同库、同账号、同主键空间强一致**；共享只做类型与导出协议（`ExportPackage v1→v2`、`schemaVersion`、`app` 字段校验）。
- 文件桥接范围（首版建议）：在线 JSON（lists / groups / tasks / steps / tags；提醒规则 / 偏好 / occurrence / 附件需扩展 v2）→ 离线导入预览 / ID 冲突拒绝覆盖 / 幂等 / 缺口明示；离线导出 JSON / Markdown / ICS → 在线导入（不默认 replace，必要时新建账号 / 空账户或合并确认）。
- 不做的部分：实时 / 自动同步、冲突自动合并、离线云端共享 / AI / MCP / 推送、同一账号跨产品会话。D 的跨产品一致性问题退化为“文件格式兼容 + 版本号 + 导入校验”，比 B 的在线 / 离线双向同步简单；但版本升级 / 字段缺口仍需契约测试。
- 可复用现有 `shared/validation/export.ts`、`shared/ics/parse.ts`、`shared/recurrence` 等；在线导出当前 v1 缺少的字段需在 P0 决定是否提供 v2（属于评估/设计，不实现）。

#### 20.3.3 P0 可行性验证清单（方案 D，未来授权后执行，非本轮）

1. **共享包可行性 spike**：从 `shared` 抽取纯逻辑包（types / validation / recurrence / quick-add / ICS / export schema），验证在线 Nuxt 应用与最小离线应用（Tauri 2 Windows / Android 或 Capacitor Android）均能引用/构建；不要求移动根应用结构（除非用户授权）。
2. **UI 复用成本测算**：挑选任务行、任务详情、完整创建页、日历视图 4 类代表组件，评估直接复制 + 改本地 repository 与抽共享组件两种路径的文件数 / 耦合点 / 预计改造量；确认 `caomei-ui`、SCSS、i18n 在离线壳可构建。
3. **平台 spike**：Tauri 2 Windows + Android（或备选 Capacitor Android）最小离线应用：本地 SQLite / 备份 / 文件导出 / OS 安全存储 / 壳打包 / 签名基线 / 体积；验证 Android 工具链、SQLCipher（若启用）、无服务端启动（不请求 `/api/*`）。
4. **文件桥接 spike**：在线 JSON v1 导出 → 离线导入预览 / ID 冲突 / 幂等 / 计数校验；离线导出 → 在线导入；明确 v2 缺口（提醒规则 / 偏好 / occurrence / 附件 / 共享 / AI 等）与是否扩展导出格式。
5. **双产品维护与发布评估**：共享包版本策略、两张 CI 流水线（在线 Docker 现有 + 离线 Windows / Android 签名发布）、升级兼容矩阵、文档 / 品牌 / 支持边界、持续维护成本；给出“可接受 / 不可接受 / 退回 C 或 B”的 go/no-go。
6. **UX 可行性**：两产品命名与边界文案、离线产品“不支持云同步 / 共享 / AI”的明确告知、导出导入引导、首次启动无账号；在线产品不出现指向不存在功能的入口。

#### 20.3.4 P0 退出门槛与停止条件

- **Go（可进入后续立项）**：共享纯逻辑包可被两产品构建；代表性 UI 组件复用成本可接受（例如复制 / 适配工作量不导致整体超过预算）；Tauri / Capacitor 至少一个目标平台可构建本地 SQLite + 备份 + 导出；文件桥接覆盖首版承诺字段并明确缺口；双产品维护成本用户可接受。
- **Stop / 退回**：若共享包抽取显著破坏在线应用构建 / 或 UI 复制维护成本不可接受 → 考虑维持方案 C（在线不动、离线缓做）或改为方案 B 单应用；若 Tauri Android / SQLite / 加密不可行 → 退回 Capacitor Android 或只做 Windows 离线产品待定；若用户需要自动同步 / 统一账号 → D 不成立，转回 B。
- **执行边界**：P0 只做评估、原型 spike（如用户授权）与成本 / 风险证据；不把原型代码并入在线应用、不创建阶段 / 不修改现有 ADR / 需求 / `AGENTS.md` / 不发布。

### 20.4 成本与维护粗估（方案 D）

| 项 | 粗估（业余口径，待 P0 修正） | 说明 |
| --- | --- | --- |
| 离线独立产品 P0–P3 | **30–65 人日** | 在 §8 A 的本地核心 / 备份 / 壳基础上增加独立应用骨架、共享包抽取、UI 适配 / 复制、独立发布基线；不含在线产品维护与商店 / 签名等待 |
| 在线产品维护 | 沿用现有 / 既定计划 | 方案 C 当前路线与 M0–M11 不变；D 不要求在线产品改模式 / 账号 / 同步；但共享包升级需回归 |
| 双产品长期维护 | 持续额外成本（未量化，P0 评估） | 两套发布 / 依赖升级 / UI 适配 / 文档 / 品牌支持；若 UI 复制则双改；若抽包则版本治理；不可忽略 |
| 相比 B 的节省 | 省去同步协议 v2 / 账号绑定 / 冲突同步 / 双模式切换的复杂度 | 需以放弃自动同步 / 统一账号 / 单产品体验为代价 |
| 相比 C 的增量 | 真正提供离线本地产品 | 满足“开箱即用 / 无后端 / 不强制账号”的离线诉求，而不是仅缓存 |

### 20.5 与既有设计 / 当前路线的关系

- **当前方案 C 不变**：在线产品继续按现有 Nuxt PWA + Nitro + better-auth + 服务端提醒 / 同步 / 备份运行；K5 / K6 / K7 / K4 既有排期不变。
- **§14–§18 设计仍有效**：已确认的目标边界、本地 SQLite / 备份 / 加密、本地档案、本地提醒仅规则、全实体 outbox / LWW、壳层 / 迁移回滚可作为离线产品（D）或 B 的本地模式基础；D 场景下可裁剪掉云连接同步 / 账号绑定部分（§16–§17 中同步 / 绑定设计仅 B 需要）。
- **方案选择（已由用户后续确认）**：用户已选择**保留方案 D 为未来首选候选、当前继续方案 C（在线）**；B 仅作为未来需要单应用自动同步时的备选；A 不单独推进；§21 记录决定并深化 P0-D 设计。本轮只补充评估，不自动替换 §19 已确认的本地优先设计边界，也不启动任何实现。
- **Backlog**：B48–B50 仍为设计讨论已收束（未排期、未授权）；新增 B51 记录方案 D 已选方向（待 P0 授权，未排期未授权；Q35–Q40 默认方向已确认但 P0-D 未授权）；若 P0-D 未来获授权并通过再正式立项需另登记阶段。

### 20.6 待用户拍板的问题（本议题 Q33–Q40）

> 2026-12-31 后续：用户选择「保留 D 为未来首选候选，当前继续方案 C」；Q33 / Q34 按此确认。Q35–Q40 已于 2027-01-02 确认默认方向但 P0-D 未授权，见 §21 与 §21.8。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q33 | 是否将方案 D（在线 / 离线两形态或独立产品）作为未来候选 | 作为并列候选保留评估；当前仍维持方案 C 在线；是否选 D 待定 | 是否接受“两个产品 / 两形态都可使用、不强行统一”的方向；与 A / B / C 的优先级 |
| Q34 | 若未来做离线产品：选 D 独立产品还是 B 单应用双模式 | 若不需要自动同步 / 统一账号，D 更简单且不侵入在线；若需要单应用无缝云同步，B 更合适 | 接受 D 的“两产品、无自动同步、手动导出导入”，还是坚持 B 的单应用可选云同步 |
> Q35–Q40 的细化版本统一在 §21.6 维护（本文档不重复维护两份）；§20.6 仅保留 Q33 / Q34 及用户选择记录。

### 20.7 补充评估结论摘要

- **方案 D 可行且边界清晰**：在线产品零侵入，离线产品独立实现；共享纯逻辑与设计系统可复用，UI 部分需抽包或复制；数据模型与发布独立，文件桥接替代实时同步；相比 B 显著降低同步 / 双模式复杂度，避免 A 放弃在线能力，弥补 C 无真正离线产品的缺口。
- **主要代价**：双产品维护 / 双发布 / UI 复用成本 / 无自动同步与账号统一 / 品牌与用户认知区分；这些必须在 P0 量化并由用户拍板，不能默认为零成本。
- **建议下一步**：本轮仍只设计 / 评估；用户已选定 D 为未来首选候选、当前继续方案 C；若后续授权，P0-D 可行性 spike（共享包 + 代表性 UI 复用 + Tauri / Capacitor 平台 + 文件桥接 + 维护评估）后再决定是否正式立项；在此之前保持方案 C 在线、B48–B50 与 B51 未排期未授权状态。

## 21. 方案 D 选定后的 P0-D 架构与平台可行性深化（2026-12-31 后续）

> 用户已选择「保留方案 D 为未来首选候选，当前继续方案 C（在线）」。本节仅深化 **P0-D 评估与设计**（架构 / 平台 / 数据桥接 / 验证门槛 / 决策点）；不实施运行代码、不运行原型 spike、不新增依赖、不创建阶段、不改 ADR / 需求 / `AGENTS.md`、不调整 K5 / K6 / K7 / K4 排期、不 push / 发布。P0-D 实际执行与后续实现均需用户另行明确授权。

### 21.1 决定记录与当前边界

- **已决定**：未来若做离线本地产品，优先按 **方案 D（独立离线产品 + 在线产品并存）** 推进，不优先做 B 的单应用双模式；B 保留为“未来确实需要单应用自动同步 / 统一账号”时的备选；A 不单独推进；C 为当前实现与运营基线。
- **当前不变**：方案 C 在线产品（Nuxt 4 PWA + Nitro + better-auth + 服务端 SQLite / 文件 + 现有共享 / 提醒 / 备份 / MCP）保持现状；不迁移、不实现、不建阶段；B48–B50 仍为设计讨论已收束（未排期）；新增 B51 记录方案 D 已选方向（待 P0 授权，未排期未授权；Q35–Q40 默认方向已确认但 P0-D 未授权）。
- **确认状态（2027-01-02）**：用户已确认 Q35–Q40 建议默认方向（见 §21.8），但明确**暂不授权 P0-D spike**；当前仅设计 / 评估，不执行 spike、不写离线应用代码、不创建阶段。
- **仍未授权**：P0-D spike（§21.3 约 5.5–12 人日）、离线独立产品实现、双产品发布 / 签名 / 商店、ADR / 需求 / 架构正文修改；需用户未来另行明确授权与容量。

### 21.2 P0-D 建议架构（设计稿，不实施）

| 层 | 建议 | 说明 / 与现有关系 |
| --- | --- | --- |
| 在线产品 | 保持根仓库 Nuxt 应用不变：现有 `pages/` / `components/` / `composables/` / `server/` / `shared/` / `packages/mcp-server` / 现有构建与发布 | **不把在线应用迁移成 monorepo 应用目录**（除非用户另行授权重构）；P0 验证共享包抽取不得回归在线构建 / 测试 / 发布 |
| 仓库 / 应用边界 | 在现有仓库增加独立离线应用目录（候选 `apps/local` 或 `packages/local-app`，具体由 P0-D1 确认），拥有独立 `package.json` / 构建 / 测试 / CI；共享纯逻辑通过 workspace 包或共享模块引用 | 当前 `pnpm-workspace.yaml` 为 `.` + `packages/*`；新增应用可能需评估 workspace 布局调整的影响；不允许为了 D 破坏现有在线应用构建 |
| 共享契约层 | 优先抽出**无运行环境依赖**的纯逻辑包：`shared/types`、`shared/validation`（排除 `env.ts` 等服务端环境依赖）、`shared/recurrence`、`shared/quick-add`、`shared/ics/parse.ts`、`shared/calendar`、`shared/utils`、导出 schema；online 与 offline 共用 | 当前 `shared` 共 62 个文件，绝大多数为纯逻辑 / 契约；少数文件需排除 / 隔离：`validation/env.ts`（`process.env`）、`ai/pricing.ts`（依赖 env）、`migration/microsoft-todo-apply.ts`（依赖 `lib/reminder-slot`）、`migration/microsoft-todo-progress.ts`（`process.stdout`），以及依赖浏览器全局的 `audio/*`、`push/*`（离线产品暂不需要）；P0-D1 以此作为初始排除清单基线；在线 `shared` 导入路径暂保持兼容，避免大面积重写 |
| 离线前端 | 静态 / SPA 构建（Vite + Vue 3 + TypeScript + caomei-ui + i18n），无 Nuxt SSR / Nitro；使用本地 repository / store（Pinia / 本地 composable）替代 `useRequestFetch` / REST | 复用组件 / 样式 / i18n 需要去除 API / route / SSR 依赖；不使用在线服务端代码（112 API / TypeORM / better-auth / Nitro 不复用） |
| 离线 UI 策略 | P0 对比两条路线：① 抽取无 API 展示组件为共享 UI 包；② 复制 / 适配必要组件到离线应用（在线不动） | 24 组件中 15 个含 fetch / auth 或 API 相关 composable；至少 `task-row` / `calendar-event` / `task-detail-panel` / `user-avatar` 等展示组件可优先抽取；`add-task-row`、`task-detail-view`、`task-create-view`、`calendar-view` 等需改本地状态 / repository。P0-D2 决定长期策略 |
| 本地数据层 | 直接沿用 §15 本地 SQLite 主库 / 独立 schema / migration / 备份恢复 / 可选加密设计；D 可**裁剪** B 专属的 `cloud_binding`、`local_changes` / `outbox`、`sync_state`（离线产品无云同步） | 离线产品只读 / 写本地；首版默认无云账号、无自动同步；附件 / 背景仍为可选增强（§14） |
| 文件桥接 | 定义版本化导出 / 导入契约（`ExportPackage v1` → 未来 v2；`schemaVersion` / `app` 校验）；在线 JSON / Markdown / ICS → 离线导入预览 / 校验 / 缺口明示；离线导出 → 在线导入（不默认 replace） | 复用 `shared/validation/export.ts`、`shared/ics/parse.ts`；不建议为 D 新建实时同步 API；共享的只有文件格式，不是两套运行数据模型 |
| 平台 / 壳层 | 沿用 §18：Tauri 2 优先验证 Windows + Android；Android 风险高则 Capacitor Android + Tauri Windows；静态 SPA + 本地 SQLite / 文件 / OS 安全存储 / 备份 | 默认不启用托盘 / 热键 / 本地通知；无服务端启动（不请求 `/api/*`）；签名 / 商店 / 更新凭据后续用户决定 |

- **共享包边界建议**：P0-D1 先冻结“契约包”（types / validation / recurrence / quick-add / ICS / calendar / utils / export schema）清单与排除项；**不急着抽 UI 共享包**，先以 4 类代表组件测算复制 vs 抽包成本；在线应用保持不改目录结构。
- **产品 / 数据独立性**：离线产品不保存 URL / session / 在线 `user_id` 绑定，不连接在线 API；其数据目录 / 备份 / 导出全部本地；在线产品也不读取离线数据库。

### 21.3 P0-D 工作包与粗估（待授权后执行，本轮不执行）

| 工作包 | 内容 | 粗估（人日） | 退出证据 |
| --- | --- | --- | --- |
| P0-D1 架构 / 仓库 / 共享包边界 | 确认 workspace 布局、共享纯逻辑包清单与排除项（`validation/env.ts` 等）；验证在线应用构建 / 测试 / 导出不受影响；确定离线应用目录 / 构建基线 | 1–2 | 共享包范围清单、在线回归证据、离线最小消费示例 |
| P0-D2 UI 复用成本 | 用 4 类代表组件（任务行、任务详情、完整创建、日历）比较“复制改造 vs 抽共享展示组件”；确认 caomei-ui / SCSS / i18n 在离线 SPA 可构建；量化总改造量 | 1–3 | 组件级工作量 / 复用结论、样式与 i18n 验证记录 |
| P0-D3 平台 spike | Tauri 2 Windows + Android（或备选 Capacitor Android）最小离线应用：本地 SQLite CRUD、备份 / 恢复、文件导出 / 导入、OS 安全存储（可选 SQLCipher）、无网络启动、壳构建与体积 / 打包基线 | 2–4 | 至少一个平台可离线运行；目标平台构建 / 备份 / 导入证据；不调用 `/api/*` |
| P0-D4 文件桥接 spike | 在线 JSON v1 → 离线导入预览 / ID 冲突 / 幂等 / 计数；离线导出 → 在线导入；列出 v2 缺口（提醒规则 / 偏好 / occurrence / 附件）与是否扩展 | 1–2 | 合成样本往返验证、缺口清单、导入失败 / 回滚说明 |
| P0-D5 发布 / 维护 / go-no-go | 两产品 CI / 版本 / 签名 / 发布方案与长期维护成本；品牌 / 文档边界；汇总 Go / Stop 建议 | 0.5–1 | 维护成本与 go/no-go 结论、后续阶段拆分建议 |
| **合计** | P0-D 仅评估 / spike；不含正式实现与签名 / 商店 / 设备等待 | **约 5.5–12 人日** | 用户确认 go 后才进入正式立项（另估 §20.4 / §8） |

- P0-D 与既有 §8 P0 的区别：§8 P0（2–4 人日）面向 A/B 的单产品本地模式 / ADR；D 需要额外验证共享包抽取、两产品 UI 复用、独立应用平台与文件桥接，故 P0-D 约 5.5–12 人日（分项 1–2 + 1–3 + 2–4 + 1–2 + 0.5–1；业余粗估，未含外部等待，需授权与容量）。

### 21.4 P0-D Go / No-Go 门槛与停止条件

| 门槛 | Go 条件（建议） | No-Go / 退回 |
| --- | --- | --- |
| 在线零回归 | 共享包抽取不改变在线 Nuxt 应用目录结构与现有构建 / 测试 / MCP / 发布；在线 `pnpm check` 等价验证通过 | 若需大幅迁移在线应用为 monorepo / 大面积改 import 且风险不可控 → 停止共享包抽取，评估复制契约或退回 C / B |
| 共享包 | 离线最小应用可无 Nuxt / Nitro 依赖消费共享纯逻辑包；排除 `validation/env.ts` 等运行环境 / 服务端依赖 | 无法在不影响在线的情况下稳定共享 → 离线应用内维护副本但需接受漂移成本，或停止 D |
| UI 复用 | 4 类代表组件有可行适配 / 复制路径，工作量与维护方式在用户可接受范围（P0 给出明确人日与长期双改风险） | UI 重写 / 双改成本不可接受 → 考虑只做小范围离线核心或退回 C / B |
| 平台 | Tauri 2 Windows 或 Android 至少一端可离线运行本地 SQLite、备份 / 恢复、文件导出 / 导入，启动不请求服务端；另一端的可行性 / 回退方案明确 | Tauri Android / SQLite / 加密不可行 → 退回 Capacitor Android / 仅 Windows（待用户定）或停止 D |
| 文件桥接 | 在线 v1 导出可导入离线核心字段并计数校验；离线导出可导入在线（合成数据、不默认 replace）；缺口清单明确 | 数据桥接不足且用户不接受扩展 v2 → 暂缓 D 或缩小首版离线范围 |
| 维护 / 产品边界 | 双产品 CI / 版本 / 签名 / 发布 / 品牌 / 支持方式清晰且用户接受长期维护成本 | 用户不接受双产品维护 / 品牌区分 → 维持方案 C 或改评估 B |

### 21.5 主要风险与缓解

| 风险 | 影响 | 缓解 / 停止条件 |
| --- | --- | --- |
| 共享包抽取影响在线应用 | 在线构建 / 类型 / 发布回归 | P0-D1 先做独立包与在线零改动验证；共享包版本化、在线回归门禁；不支持就保留在线内 `shared` 并只导出无副作用子集，必要时停止 D |
| UI 复用 / 双维护成本高 | 两套 UI 漂移、改版双倍成本 | P0-D2 量化 4 类组件；优先保留在线组件不动，离线复制最小核心页面；设定停止 / 缩减范围条件 |
| 平台 / 原生能力不确定 | Tauri Android / SQLCipher / 备份 / 文件能力不可行 | P0-D3 spike 先局部构建；Android 风险高退回 Capacitor Android 或仅 Windows；不承诺未验证能力 |
| 数据模型 / 导出缺口 | 离线无法迁移提醒 / 偏好 / occurrence / 附件；两产品数据不一致 | 明确 v1 支持字段与缺口；P0-D4 列出 v2 清单；用户决定是否扩展导出；不默认 replace 清空在线数据 |
| 双产品发布 / 品牌 / 用户认知 | 用户误以为两端自动同步；维护资源分散 | 明确产品命名（在线版 / 离线版）与「不自动同步」文案；独立版本 / CI / 文档；用户确认维护投入；不在本轮建品牌 / 发布 |
| 范围膨胀成 B / 同步项目 | 失去 D 的简单性 | D 默认不做云同步 / 账号绑定 / outbox 同步；若用户后续要求同步，按 Q39 另行立项转 B 或单独同步产品 |

### 21.6 Q35–Q40 问题与确认记录（接续 §20.6）

> 2027-01-02 用户已确认按建议默认方向执行 Q35–Q40，但明确暂不授权 P0-D spike（仅设计）；确认记录见 §21.8，执行状态见 §21.7。

| 编号 | 问题 | 建议默认 | 需用户确认 |
| --- | --- | --- | --- |
| Q35 | 文件桥接 / 导出 v2 | 首版：在线 JSON v1 / Markdown / ICS ↔ 离线；缺口（提醒规则 / 偏好 / occurrence / 附件）明示；v2 是否扩展另定 | 是否需要导出 v2 纳入哪些字段；是否接受首版缺口 |
| Q36 | 产品 / 品牌 / 命名 | 同品牌两形态 / 产品（如在线版 / 离线版）或独立命名，均明确“数据不自动同步”；安装包名 / 应用标识待定 | 品牌命名 / 安装包名称 / 是否允许同一用户并用两产品；是否要统一品牌设计 |
| Q37 | 仓库 / UI 策略 | 同仓独立离线应用 + 共享纯逻辑包；在线应用目录不动；UI 复制 vs 抽包由 P0-D2 决定 | 是否接受同仓独立应用 / 共享包；是否允许复制关键 UI 组件；是否需要独立仓库 / 团队 |
| Q38 | 双产品发布 / 维护 | 在线与离线独立版本 / CI / 签名 / 发布；凭据只在 CI secrets；长期双维护需用户接受 | 发布渠道（官网 / GitHub / Play / 侧载 / F-Droid）；签名证书 / 更新密钥归属；维护责任 |
| Q39 | 离线产品是否保留云同步 | D 默认不提供云同步 / 账号绑定 / 自动多端；若未来需要另立同步项目（转 B 或新同步产品） | 是否确认 D 无自动同步；未来是否仍希望保留连接在线账号的可能 |
| Q40 | P0-D 评估授权与范围 | 当前仅设计，不执行 spike；若授权，按 §21.3（共享包 / UI / 平台 / 文件桥接 / 发布评估，约 5.5–12 人日）执行；不并入生产代码 / 不创建阶段 | 是否授权 P0-D；目标平台优先顺序（Windows / Android）；能否接受上述粗估与回退（C / B） |

### 21.7 下一步

- **本轮仍只做评估 / 设计**：用户已确认 Q35–Q40 默认方向，但**暂不授权 P0-D spike**；不实施 P0-D、不写离线应用代码、不创建阶段、不改 ADR / 需求 / AGENTS、不 push / 发布；当前方案 C 在线与 B48–B50/B51 未排期未授权状态保持不变。
- 若未来用户另行授权 P0-D：按 §21.3 顺序先做共享包 / UI 复用 / 平台 / 文件桥接 / 发布评估，输出 go/no-go 证据后再决定是否正式立项；若 P0-D 不通过则维持方案 C 或改评估 B。
- 方案 D 的正式实现估算（§20.4 约 30–65 人日 + 双产品长期维护）将在 P0-D 证据回填后细化；当前不给出启动承诺。

### 21.8 用户确认记录（2027-01-02）

> 用户回复：「确认默认方向，但暂不授权 P0-D（仅设计）」。以下为已确认的方向默认值与仍未授权的边界；仅记录设计 / 评估结论，不代表实现、阶段、ADR 或需求变更已获授权。表中「已确认方向默认」为 §21.6 建议默认的确认快照；未决项以本表「仍未授权 / 待未来决定」列为准。

| 编号 | 已确认方向默认 | 仍未授权 / 待未来决定 |
| --- | --- | --- |
| Q35 | 文件桥接 / 导出 v2 首版按在线 JSON v1 / Markdown / ICS ↔ 离线导入；提醒规则 / 偏好 / occurrence / 附件缺口明示；v2 扩展待后续评估 | 扩展 v2 的具体字段与时机未定 |
| Q36 | 产品 / 品牌倾向同品牌两形态（在线版 / 离线版）或独立命名均可，须明确标注「数据不自动同步」；安装包名 / 应用标识待定 | 最终品牌 / 安装包名称 / 统一品牌设计尚未拍板 |
| Q37 | 同仓独立离线应用 + 共享纯逻辑契约包；在线应用目录保持不动；UI 复制 vs 抽包由 P0-D2 决定 | 具体应用目录 / workspace 改造、是否复制关键 UI 组件需 P0-D2 验证 |
| Q38 | 在线与离线独立版本 / CI / 签名 / 发布；凭据只走 CI secrets；双产品长期维护需用户接受 | 发布渠道 / 签名证书与更新密钥归属 / 维护责任尚未拍板；不自动发布 |
| Q39 | 离线产品默认不提供云同步 / 账号绑定 / 自动多端；未来若需要另立同步项目（转 B 或新同步产品） | 是否需要未来「可选云同步」由用户另行决定 |
| Q40 | 当前仅设计 / 评估，不执行 P0-D spike；若未来授权按 §21.3（约 5.5–12 人日）执行，不并入生产代码、不创建阶段 | **P0-D spike 暂不授权**；平台优先顺序（Windows / Android）与回退（C / B）待授权时确认 |

- **当前执行状态**：方案 C 在线产品保持现状；不执行 P0-D、不写代码、不建阶段、不改 ADR / 需求 / AGENTS、不调整 K5 / K6 / K7 / K4 排期、不 push / 发布。
- **设计 / 评估已收束**：本条确认后，方案 D 的设计方向已足以支撑未来重新开启时的 P0-D 启动；未来只需用户再次明确授权 P0-D 的范围、平台顺序与容量后，即可按 §21.3 开始 spike；在此之前保持 B51「已选方向（待 P0 授权，未排期未授权）」，不自动启动。
